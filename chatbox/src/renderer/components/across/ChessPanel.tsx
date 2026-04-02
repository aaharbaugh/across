import { Chess } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import type { BlockDefinition } from '@shared/across/types'

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface ChessPanelProps {
  block: Extract<BlockDefinition, { type: 'chess_game' }>
  /** Called after a valid move — passes the new FEN and the move in SAN notation */
  onMove?: (fen: string, san: string) => void
}

// ─── Minimax engine ─────────────────────────────────────────────────────────────

const PIECE_VALUES: Record<string, number> = {
  p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000,
}

function evaluateBoard(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === 'w' ? -99999 : 99999
  if (game.isDraw()) return 0

  let score = 0
  const board = game.board()
  for (const row of board) {
    for (const sq of row) {
      if (!sq) continue
      const val = PIECE_VALUES[sq.type] ?? 0
      score += sq.color === 'w' ? val : -val
    }
  }
  return score
}

function minimax(
  game: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
): number {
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

function getBestMove(game: Chess, aiColor: 'w' | 'b', depth = 3): string | null {
  const moves = game.moves()
  if (moves.length === 0) return null

  const maximizing = aiColor === 'w'
  let bestMove: string | null = null
  let bestScore = maximizing ? -Infinity : Infinity

  // Shuffle for variety at equal evaluations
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

// ─── Component ──────────────────────────────────────────────────────────────────

export function ChessPanel({ block, onMove }: ChessPanelProps) {
  const gameRef = useRef(new Chess(block.fen))
  const [fen, setFen] = useState(block.fen)
  const [status, setStatus] = useState<string>('')
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null)
  const [thinking, setThinking] = useState(false)
  const playerColor = block.playerColor === 'b' ? 'black' : 'white'
  const aiColor: 'w' | 'b' = playerColor === 'white' ? 'b' : 'w'

  // Re-initialise if the starting position changes
  useEffect(() => {
    gameRef.current = new Chess(block.fen)
    setFen(block.fen)
    setLastMove(null)
    setStatus('')
    setThinking(false)
  }, [block.fen])

  const updateStatus = useCallback((game: Chess) => {
    if (game.isCheckmate()) setStatus('Checkmate!')
    else if (game.isDraw()) setStatus('Draw')
    else if (game.isStalemate()) setStatus('Stalemate')
    else if (game.isCheck()) setStatus('Check!')
    else setStatus('')
  }, [])

  const applyAiMove = useCallback(
    (game: Chess) => {
      if (game.isGameOver()) return
      if (game.turn() !== aiColor) return

      setThinking(true)
      // Defer so the player's move renders first
      setTimeout(() => {
        const best = getBestMove(game, aiColor, 3)
        if (best) {
          const result = game.move(best)
          if (result) {
            const newFen = game.fen()
            setFen(newFen)
            setLastMove({ from: result.from, to: result.to })
            updateStatus(game)
            onMove?.(newFen, result.san)
          }
        }
        setThinking(false)
      }, 80)
    },
    [aiColor, onMove, updateStatus]
  )

  const onDrop = useCallback(
    ({ sourceSquare, targetSquare }: { piece: unknown; sourceSquare: string; targetSquare: string | null }): boolean => {
      if (!targetSquare || thinking) return false
      const game = gameRef.current
      if (game.turn() !== (playerColor === 'white' ? 'w' : 'b')) return false
      try {
        const move = game.move({ from: sourceSquare, to: targetSquare, promotion: 'q' })
        if (!move) return false
        const newFen = game.fen()
        setFen(newFen)
        setLastMove({ from: sourceSquare, to: targetSquare })
        updateStatus(game)
        onMove?.(newFen, move.san)
        // Let the AI respond
        applyAiMove(game)
        return true
      } catch {
        return false
      }
    },
    [thinking, playerColor, onMove, updateStatus, applyAiMove]
  )

  const handleReset = () => {
    gameRef.current = new Chess(block.fen)
    setFen(block.fen)
    setLastMove(null)
    setStatus('')
    setThinking(false)
  }

  const customSquareStyles: Record<string, React.CSSProperties> = {}
  if (lastMove) {
    customSquareStyles[lastMove.from] = { background: 'rgba(255, 255, 0, 0.35)' }
    customSquareStyles[lastMove.to]   = { background: 'rgba(255, 255, 0, 0.55)' }
  }

  const turnLabel = gameRef.current.turn() === 'w' ? 'White' : 'Black'
  const isPlayerTurn = gameRef.current.turn() === (playerColor === 'white' ? 'w' : 'b')

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      background: '#1a1a2e', borderLeft: '1px solid #2d2d4e',
    }}>
      {/* Header */}
      <div style={{
        padding: '10px 14px', borderBottom: '1px solid #2d2d4e',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ color: 'white', fontWeight: 700, fontSize: 13 }}>
            ♟ Chess
          </div>
          {block.caption && (
            <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 2 }}>{block.caption}</div>
          )}
        </div>
        <button
          onClick={handleReset}
          style={{
            background: 'none', border: '1px solid #3d3d5e', borderRadius: 4,
            color: '#94a3b8', fontSize: 11, padding: '3px 8px', cursor: 'pointer',
          }}
        >
          Reset
        </button>
      </div>

      {/* Board */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <div style={{ width: '100%', maxWidth: 360, position: 'relative' }}>
          <Chessboard
            options={{
              position: fen,
              onPieceDrop: onDrop,
              boardOrientation: playerColor,
              squareStyles: customSquareStyles,
              boardStyle: { borderRadius: 4, boxShadow: '0 4px 24px rgba(0,0,0,0.5)' },
              darkSquareStyle: { backgroundColor: '#4a4a8a' },
              lightSquareStyle: { backgroundColor: '#d4d4f0' },
            }}
          />
          {thinking && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              background: 'rgba(0,0,0,0.18)', borderRadius: 4, pointerEvents: 'none',
            }}>
              <span style={{ color: 'white', fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}>
                thinking…
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Status bar */}
      <div style={{
        padding: '8px 14px', borderTop: '1px solid #2d2d4e',
        minHeight: 36, display: 'flex', alignItems: 'center', gap: 8,
      }}>
        {status ? (
          <span style={{ color: '#f59e0b', fontSize: 12, fontWeight: 700 }}>{status}</span>
        ) : (
          <span style={{ color: thinking ? '#6366f1' : isPlayerTurn ? '#22c55e' : '#64748b', fontSize: 11, fontWeight: thinking || isPlayerTurn ? 600 : 400 }}>
            {thinking ? 'Opponent thinking…' : `${turnLabel} to move${isPlayerTurn ? ' — your turn' : ''}`}
          </span>
        )}
      </div>
    </div>
  )
}
