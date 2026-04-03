import NiceModal from '@ebay/nice-modal-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useUIStore } from '@/stores/uiStore'
import { AcrossBlockRenderer } from '@/components/chat/AcrossBlockRenderer'
import { ChessPanel } from './ChessPanel'
import { useEncounterRunner } from '@/across/useEncounterRunner'
import type { EncounterMessage } from '@/across/useEncounterRunner'
import { useSettingsStore } from '@/stores/settingsStore'
import type { BlockDefinition } from '@shared/across/types'

interface EncounterPageProps {
  graphId: string
}

// ─── Narrative scroll ──────────────────────────────────────────────────────────
// No chat bubbles. Everything renders as a continuous narrative — narrator text,
// character dialogue, chess boards, choices. The student's typed words appear
// as their own dialogue line, indistinguishable in format from any other voice.

function NarrativeBlock({
  msg,
  isLatest,
  onChoice,
}: {
  msg: EncounterMessage
  isLatest: boolean
  onChoice: (variableName: string, value: string) => void
}) {
  return (
    <div style={{ marginBottom: 4 }}>
      {msg.parts.map((part, i) => {
        if (part.kind === 'block') {
          return (
            <AcrossBlockRenderer
              key={i}
              blocks={[part.block]}
              onChoice={msg.role === 'assistant' ? onChoice : undefined}
            />
          )
        }
        // plain text parts (shouldn't appear often — most content is blocks)
        return (
          <p key={i} style={{ fontSize: 14, lineHeight: 1.7, color: '#111827', margin: '4px 0' }}>
            {part.text}
          </p>
        )
      })}
      {msg.streaming && (
        <span style={{ display: 'inline-block', opacity: 0.4, fontSize: 18 }}>▌</span>
      )}
    </div>
  )
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export function EncounterPage({ graphId }: EncounterPageProps) {
  const navigate = useNavigate()
  const { messages, execState, graph, status, error, start, sendMessage, sendChessAnalysis, updateChessFen, selectChoice } =
    useEncounterRunner(graphId)
  const profile = useSettingsStore((s) => s.acrossStudentProfile)
  const isTeacherMode = useSettingsStore((s) => s.isTeacherMode)
  const showSidebar = useUIStore((s) => s.showSidebar)
  const setShowSidebar = useUIStore((s) => s.setShowSidebar)
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const hasAutoStarted = useRef(false)

  // Auto-start
  useEffect(() => {
    if (graph && status === 'idle' && !hasAutoStarted.current) {
      hasAutoStarted.current = true
      start()
    }
  }, [graph, status, start])

  // Detect active chess game
  const activeChessGame = useMemo((): Extract<BlockDefinition, { type: 'chess_game' }> | null => {
    for (let i = messages.length - 1; i >= 0; i--) {
      for (const part of messages[i].parts) {
        if (part.kind === 'block' && part.block.type === 'chess_game') {
          return part.block as Extract<BlockDefinition, { type: 'chess_game' }>
        }
      }
    }
    return null
  }, [messages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (status === 'awaiting_input') inputRef.current?.focus()
  }, [status])

  const handleSend = () => {
    const text = input.trim()
    if (!text || status !== 'awaiting_input') return
    setInput('')
    sendMessage(text)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleChessMove = (fen: string, san: string) => {
    if (!activeChessGame?.analyzeOnMove) return
    sendChessAnalysis(fen, san)
  }

  const lastAssistantIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i
    }
    return -1
  }, [messages])

  const isGenerating = status === 'generating' || status === 'loading' || status === 'awaiting_tool'
  const studentName = profile?.name ?? 'You'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#f9fafb' }}>

      {/* Minimal header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 16px',
        background: 'white',
        borderBottom: '1px solid #e5e7eb',
        flexShrink: 0,
      }}>
        {!showSidebar && (
          <button
            onClick={() => setShowSidebar(true)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', fontSize: 16, padding: '0 4px' }}
          >☰</button>
        )}
        <button
          onClick={() => navigate({ to: '/' })}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#374151', fontSize: 18, padding: '0 4px' }}
        >←</button>

        <div style={{ flex: 1 }}>
          {isGenerating && (
            <div style={{ fontSize: 11, color: '#f59e0b', letterSpacing: '0.08em' }}>
              ● LIVE
            </div>
          )}
        </div>

        <button
          onClick={() => NiceModal.show('student-onboarding')}
          style={{
            background: '#f3f4f6', border: 'none',
            borderRadius: 20, cursor: 'pointer', padding: '3px 10px',
            fontSize: 12, color: '#374151', fontWeight: 600,
          }}
        >
          {studentName}
        </button>

        {execState && execState.conceptsLearned.length > 0 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 300 }}>
            {execState.conceptsLearned.filter(Boolean).map((concept, i) => (
              <div
                key={i}
                title={concept}
                style={{
                  background: '#ede9fe', color: '#5b21b6',
                  borderRadius: 20, padding: '2px 8px', fontSize: 10, fontWeight: 600,
                  border: '1px solid #c4b5fd',
                  maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}
              >
                {concept}
              </div>
            ))}
          </div>
        )}

        {isTeacherMode && (
          <button
            onClick={() => { hasAutoStarted.current = false; start() }}
            style={{
              background: '#f3f4f6', color: '#374151',
              border: '1px solid #d1d5db', borderRadius: 6,
              padding: '3px 10px', fontSize: 11, cursor: 'pointer',
            }}
          >↺</button>
        )}
      </div>

      {/* Narrative + chess */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* Narrative scroll */}
        <div style={{
          flex: 1, overflowY: 'auto', padding: '32px 24px',
          maxWidth: 720, margin: '0 auto', width: '100%',
          minWidth: 0,
        }}>
          {error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: 16, color: '#991b1b', marginBottom: 16 }}>
              {error}
            </div>
          )}

          {status === 'loading' && messages.length === 0 && (
            <div style={{ textAlign: 'center', color: '#4b5563', paddingTop: 120 }}>
              <div style={{ fontSize: 28, marginBottom: 12, opacity: 0.5 }}>✦</div>
              <div style={{ fontSize: 13, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#6b7280' }}>
                Entering the world
              </div>
            </div>
          )}

          {messages.map((msg, idx) => (
            <NarrativeBlock
              key={msg.id}
              msg={msg}
              isLatest={idx === lastAssistantIndex}
              onChoice={selectChoice}
            />
          ))}

          <div ref={bottomRef} />
        </div>

        {activeChessGame && (
          <div style={{ width: 380, flexShrink: 0, display: 'flex', flexDirection: 'column', background: '#f3f4f6', borderLeft: '1px solid #e5e7eb' }}>
            <ChessPanel block={activeChessGame} onMove={handleChessMove} onPositionChange={updateChessFen} />
          </div>
        )}
      </div>

      {/* Input — styled as a script line, not a chat box */}
      <div style={{ background: 'white', borderTop: '1px solid #e5e7eb', flexShrink: 0 }}>
      <div style={{ padding: '12px 24px 16px', maxWidth: 720, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
        {status === 'awaiting_input' && (
          <div style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '0.12em',
            textTransform: 'uppercase', color: '#6366f1', marginBottom: 6,
          }}>
            {studentName}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              status === 'awaiting_input'
                ? '…'
                : isGenerating
                  ? ''
                  : '…'
            }
            disabled={status !== 'awaiting_input'}
            rows={2}
            style={{
              flex: 1, resize: 'none',
              border: 'none',
              borderBottom: `1px solid ${status === 'awaiting_input' ? 'rgba(99,102,241,0.5)' : '#e5e7eb'}`,
              padding: '6px 0', fontSize: 14,
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              outline: 'none', lineHeight: 1.6,
              background: 'transparent',
              color: status !== 'awaiting_input' ? '#9ca3af' : '#111827',
              transition: 'border-color 0.2s',
            }}
          />
          <button
            onClick={handleSend}
            disabled={status !== 'awaiting_input' || !input.trim()}
            style={{
              background: 'none',
              color: status !== 'awaiting_input' || !input.trim() ? '#374151' : '#6366f1',
              border: 'none', cursor: 'pointer',
              fontSize: 18, padding: '6px 4px',
              transition: 'color 0.15s',
            }}
          >→</button>
        </div>

        {execState && execState.attempts > 0 && status === 'awaiting_input' && (
          <div style={{ fontSize: 10, color: '#f59e0b', marginTop: 6, letterSpacing: '0.04em' }}>
            attempt {execState.attempts}
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
