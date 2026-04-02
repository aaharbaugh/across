import { Chess } from 'chess.js'
import type { ToolResult } from './types'

const BASE = 'https://lichess.org/api'

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Replay a PGN up to `ply` half-moves and return the resulting FEN. */
function fenAtPly(pgn: string, ply: number): string {
  const game = new Chess()
  game.loadPgn(pgn)
  const moves = game.history({ verbose: true })

  const board = new Chess()
  for (let i = 0; i < ply && i < moves.length; i++) {
    board.move(moves[i])
  }
  return board.fen()
}

// ─── Tools ───────────────────────────────────────────────────────────────────

/**
 * Fetch today's Lichess daily puzzle.
 * Sets: puzzleFen, puzzleId, puzzleRating, puzzleThemes, puzzleSolution
 */
export async function lichess_daily_puzzle(_args: Record<string, unknown>): Promise<ToolResult> {
  const res = await fetch(`${BASE}/puzzle/daily`, {
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`Lichess daily puzzle: ${res.status} ${res.statusText}`)

  const data = await res.json() as {
    game: { pgn: string }
    puzzle: { id: string; rating: number; initialPly: number; themes: string[]; solution: string[] }
  }

  const fen = fenAtPly(data.game.pgn, data.puzzle.initialPly)

  return {
    variables: {
      puzzleFen: fen,
      puzzleId: data.puzzle.id,
      puzzleRating: data.puzzle.rating,
      puzzleThemes: data.puzzle.themes,
      puzzleSolution: data.puzzle.solution,
    },
    blocks: [
      {
        type: 'chess_board',
        fen,
        caption: `Daily Puzzle · Rating ${data.puzzle.rating} · ${data.puzzle.themes.slice(0, 3).join(', ')}`,
      },
    ],
  }
}

/**
 * Fetch a Lichess puzzle by theme (e.g. fork, pin, mateIn1, endgame).
 * Falls back to the daily puzzle if no specific theme endpoint is available.
 * Sets: same as daily_puzzle
 */
export async function lichess_puzzle_by_theme(args: Record<string, unknown>): Promise<ToolResult> {
  const theme = typeof args.theme === 'string' ? args.theme : ''
  const difficulty = typeof args.difficulty === 'string' ? args.difficulty : 'normal'

  // Lichess doesn't have a simple public "random by theme" endpoint without auth,
  // so we use the puzzle batch endpoint with angle + difficulty filters
  const url = theme
    ? `${BASE}/puzzle/next?angle=${encodeURIComponent(theme)}&difficulty=${difficulty}`
    : `${BASE}/puzzle/daily`

  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    // Fall back to daily if themed request fails (e.g. needs auth)
    return lichess_daily_puzzle(args)
  }

  const data = await res.json() as {
    game: { pgn: string }
    puzzle: { id: string; rating: number; initialPly: number; themes: string[]; solution: string[] }
  }

  const fen = fenAtPly(data.game.pgn, data.puzzle.initialPly)
  const label = theme ? `${theme} puzzle` : 'Daily Puzzle'

  return {
    variables: {
      puzzleFen: fen,
      puzzleId: data.puzzle.id,
      puzzleRating: data.puzzle.rating,
      puzzleThemes: data.puzzle.themes,
      puzzleSolution: data.puzzle.solution,
    },
    blocks: [
      {
        type: 'chess_board',
        fen,
        caption: `${label} · Rating ${data.puzzle.rating} · ${data.puzzle.themes.slice(0, 3).join(', ')}`,
      },
    ],
  }
}

/**
 * Evaluate a chess position using Lichess cloud eval (stockfish).
 * Requires args.fen — typically set from a previous chess_game interaction.
 * Sets: evalScore, evalDepth, evalBestMove
 */
export async function lichess_cloud_eval(args: Record<string, unknown>): Promise<ToolResult> {
  const fen = typeof args.fen === 'string' ? args.fen : ''
  if (!fen) return { variables: { evalError: 'No FEN provided' } }

  const url = `${BASE}/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=1`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })

  if (!res.ok) {
    return { variables: { evalError: `Cloud eval unavailable (${res.status})` } }
  }

  const data = await res.json() as {
    fen: string
    depth: number
    knodes: number
    pvs: Array<{ moves: string; cp?: number; mate?: number }>
  }

  const pv = data.pvs[0]
  const bestMove = pv?.moves?.split(' ')[0] ?? ''
  const score = pv?.cp != null ? `${(pv.cp / 100).toFixed(2)}` : pv?.mate != null ? `M${pv.mate}` : '?'

  return {
    variables: {
      evalScore: score,
      evalDepth: data.depth,
      evalBestMove: bestMove,
    },
    blocks: [
      {
        type: 'info_card',
        title: 'Position Analysis',
        body: `Score: ${score} · Best move: ${bestMove} · Depth: ${data.depth}`,
        variant: 'accent',
      },
    ],
  }
}
