import { Chess } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import type { BlockDefinition } from '@shared/across/types'
import type { ChessWorkerRequest, ChessWorkerResponse } from './chessWorker'

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface ChessPanelProps {
  block: Extract<BlockDefinition, { type: 'chess_game' }>
  /** Called after a valid player move — passes the new FEN and the move in SAN */
  onMove?: (fen: string, san: string) => void
  /** Called after every position change (player OR AI) — for tracking current board state */
  onPositionChange?: (fen: string) => void
}

// ─── Component ──────────────────────────────────────────────────────────────────

export function ChessPanel({ block, onMove, onPositionChange }: ChessPanelProps) {
  const gameRef = useRef(new Chess(block.fen))
  const [fen, setFen] = useState(block.fen)
  const [status, setStatus] = useState<string>('')
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null)
  const [thinking, setThinking] = useState(false)
  const playerColor = block.playerColor === 'b' ? 'black' : 'white'
  const aiColor: 'w' | 'b' = playerColor === 'white' ? 'b' : 'w'

  // ─── Web worker for off-thread minimax ──────────────────────────────────────

  const workerRef = useRef<Worker | null>(null)
  // Map from request id → resolve callback, so we can handle concurrent requests
  const pendingRef = useRef<Map<number, (move: string | null) => void>>(new Map())
  const requestIdRef = useRef(0)

  useEffect(() => {
    const worker = new Worker(
      new URL('./chessWorker.ts', import.meta.url),
      { type: 'module' },
    )
    worker.onmessage = (event: MessageEvent<ChessWorkerResponse>) => {
      const { id, bestMove } = event.data
      const resolve = pendingRef.current.get(id)
      if (resolve) {
        pendingRef.current.delete(id)
        resolve(bestMove)
      }
    }
    workerRef.current = worker
    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  function askWorker(fen: string, aiColor: 'w' | 'b', depth: number): Promise<string | null> {
    return new Promise((resolve) => {
      const worker = workerRef.current
      if (!worker) { resolve(null); return }
      const id = ++requestIdRef.current
      pendingRef.current.set(id, resolve)
      const req: ChessWorkerRequest = { id, fen, aiColor, depth }
      worker.postMessage(req)
    })
  }

  // ─── Re-initialise when starting position changes ───────────────────────────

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
      // Run minimax off-thread — no UI freeze
      void askWorker(game.fen(), aiColor, 3).then((best) => {
        if (best) {
          try {
            const result = game.move(best)
            if (result) {
              const newFen = game.fen()
              setFen(newFen)
              setLastMove({ from: result.from, to: result.to })
              updateStatus(game)
              onPositionChange?.(newFen)
              // Do NOT call onMove — only player moves trigger analysis
            }
          } catch {
            // illegal move from worker (shouldn't happen); ignore
          }
        }
        setThinking(false)
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [aiColor, updateStatus, onPositionChange]
  )

  const onDrop = useCallback(
    (sourceSquare: string, targetSquare: string): boolean => {
      if (thinking) return false
      const game = gameRef.current
      if (game.turn() !== (playerColor === 'white' ? 'w' : 'b')) return false
      try {
        const move = game.move({ from: sourceSquare, to: targetSquare, promotion: 'q' })
        if (!move) return false
        const newFen = game.fen()
        setFen(newFen)
        setLastMove({ from: sourceSquare, to: targetSquare })
        updateStatus(game)
        onPositionChange?.(newFen)
        onMove?.(newFen, move.san)
        applyAiMove(game)
        return true
      } catch {
        return false
      }
    },
    [thinking, playerColor, onMove, onPositionChange, updateStatus, applyAiMove]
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
            position={fen}
            onPieceDrop={onDrop}
            boardOrientation={playerColor}
            customSquareStyles={customSquareStyles}
            customBoardStyle={{ borderRadius: 4, boxShadow: '0 4px 24px rgba(0,0,0,0.5)' }}
            customDarkSquareStyle={{ backgroundColor: '#4a4a8a' }}
            customLightSquareStyle={{ backgroundColor: '#d4d4f0' }}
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
