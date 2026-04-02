import { Chess } from 'chess.js'

// ─── Minimax engine (runs off-thread) ──────────────────────────────────────────

const PIECE_VALUES: Record<string, number> = {
  p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000,
}

function evaluateBoard(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === 'w' ? -99999 : 99999
  if (game.isDraw()) return 0
  let score = 0
  for (const row of game.board()) {
    for (const sq of row) {
      if (!sq) continue
      const val = PIECE_VALUES[sq.type] ?? 0
      score += sq.color === 'w' ? val : -val
    }
  }
  return score
}

function minimax(game: Chess, depth: number, alpha: number, beta: number, maximizing: boolean): number {
  if (depth === 0 || game.isGameOver()) return evaluateBoard(game)
  const moves = game.moves()
  if (maximizing) {
    let best = -Infinity
    for (const move of moves) {
      game.move(move)
      best = Math.max(best, minimax(game, depth - 1, alpha, beta, false))
      game.undo()
      alpha = Math.max(alpha, best)
      if (beta <= alpha) break
    }
    return best
  } else {
    let best = Infinity
    for (const move of moves) {
      game.move(move)
      best = Math.min(best, minimax(game, depth - 1, alpha, beta, true))
      game.undo()
      beta = Math.min(beta, best)
      if (beta <= alpha) break
    }
    return best
  }
}

function getBestMove(game: Chess, aiColor: 'w' | 'b', depth: number): string | null {
  const moves = game.moves()
  if (moves.length === 0) return null
  const maximizing = aiColor === 'w'
  let bestMove: string | null = null
  let bestScore = maximizing ? -Infinity : Infinity
  const shuffled = [...moves].sort(() => Math.random() - 0.5)
  for (const move of shuffled) {
    game.move(move)
    const score = minimax(game, depth - 1, -Infinity, Infinity, !maximizing)
    game.undo()
    if (maximizing ? score > bestScore : score < bestScore) {
      bestScore = score
      bestMove = move
    }
  }
  return bestMove
}

// ─── Worker message handler ────────────────────────────────────────────────────

export interface ChessWorkerRequest {
  id: number
  fen: string
  aiColor: 'w' | 'b'
  depth: number
}

export interface ChessWorkerResponse {
  id: number
  bestMove: string | null
}

self.onmessage = (event: MessageEvent<ChessWorkerRequest>) => {
  const { id, fen, aiColor, depth } = event.data
  const game = new Chess(fen)
  const bestMove = getBestMove(game, aiColor, depth)
  const response: ChessWorkerResponse = { id, bestMove }
  self.postMessage(response)
}
