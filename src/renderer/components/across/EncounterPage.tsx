import NiceModal from '@ebay/nice-modal-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useUIStore } from '@/stores/uiStore'
import { AcrossBlockRenderer } from '@/components/chat/AcrossBlockRenderer'
import { ChessPanel } from './ChessPanel'
import { SimulationPanel } from './SimulationPanel'
import { useEncounterRunner } from '@/across/useEncounterRunner'
import type { EncounterMessage } from '@/across/useEncounterRunner'
import { useSettingsStore } from '@/stores/settingsStore'
import type { BlockDefinition } from '@shared/across/types'

interface EncounterPageProps {
  graphId: string
}

// ─── Types ─────────────────────────────────────────────────────────────────────

type ChessGameBlock = Extract<BlockDefinition, { type: 'chess_game' }>

interface FloatingPanel {
  id: string
  type: 'chess'
  data: ChessGameBlock
  pos: { x: number; y: number }
  minimized: boolean
}

interface DragState {
  panelId: string
  startX: number
  startY: number
  origX: number
  origY: number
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
  onChoice: (variableName: string, value: string, label: string) => void
}) {
  // Collect all block parts into one array so AcrossBlockRenderer sees the full message.
  const blocks = msg.parts
    .filter((p): p is Extract<typeof p, { kind: 'block' }> => p.kind === 'block')
    .map(p => p.block)

  const textParts = msg.parts.filter(
    (p): p is Extract<typeof p, { kind: 'text' }> => p.kind === 'text'
  )

  return (
    <div style={{ marginBottom: 4 }}>
      {textParts.map((part, i) => (
        <p key={i} style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--enc-text, #111827)', margin: '4px 0' }}>
          {part.text}
        </p>
      ))}
      {blocks.length > 0 && (
        <AcrossBlockRenderer
          blocks={blocks}
          onChoice={msg.role === 'assistant' ? onChoice : undefined}
        />
      )}
      {msg.streaming && (
        <div style={{ display: 'flex', gap: 3, margin: '6px 0', opacity: 0.35 }}>
          {[0, 1, 2].map(i => (
            <div
              key={i}
              style={{
                width: 4, height: 4, borderRadius: '50%', background: '#6366f1',
                animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export function EncounterPage({ graphId }: EncounterPageProps) {
  const navigate = useNavigate()
  const { messages, execState, graph, status, error, suggestedReplies, activeSimulation, hasPendingRestart, pendingRestartIsStuck, hasActiveGate, start, sendMessage, continueLesson, sendChessAnalysis, updateChessFen, selectChoice, submitSimulation } =
    useEncounterRunner(graphId)
  const profile = useSettingsStore((s) => s.acrossStudentProfile)
  const isTeacherMode = useSettingsStore((s) => s.isTeacherMode)
  const showSidebar = useUIStore((s) => s.showSidebar)
  const setShowSidebar = useUIStore((s) => s.setShowSidebar)
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  // Hide suggested replies when the current scene already has a choice block
  const lastAssistantMsg = [...messages].reverse().find(m => m.role === 'assistant')
  const hasActiveChoiceBlock = lastAssistantMsg?.parts.some(
    p => p.kind === 'block' && p.block.type === 'choice'
  ) ?? false
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const hasAutoStarted = useRef(false)

  // Floating panel state
  const [openPanels, setOpenPanels] = useState<FloatingPanel[]>([])
  const closedPanelIds = useRef<Set<string>>(new Set())
  const draggingRef = useRef<DragState | null>(null)

  // Reset auto-start flag when graphId changes so re-navigation always starts fresh
  useEffect(() => {
    hasAutoStarted.current = false
  }, [graphId])

  // Auto-start
  useEffect(() => {
    if (graph && status === 'idle' && !hasAutoStarted.current) {
      hasAutoStarted.current = true
      start()
    }
  }, [graph, status, start])

  // Detect new chess_game blocks and open floating panels for them
  useEffect(() => {
    for (const msg of messages) {
      for (const part of msg.parts) {
        if (part.kind === 'block' && part.block.type === 'chess_game') {
          const block = part.block as ChessGameBlock
          if (closedPanelIds.current.has(msg.id)) continue
          setOpenPanels(prev => {
            if (prev.some(p => p.id === msg.id)) return prev
            return [...prev, {
              id: msg.id,
              type: 'chess',
              data: block,
              pos: { x: Math.max(20, window.innerWidth - 420), y: 80 },
              minimized: false,
            }]
          })
        }
      }
    }
  }, [messages])

  // Drag tracking — use refs so listeners don't need re-registration
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const drag = draggingRef.current
      if (!drag) return
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      setOpenPanels(prev =>
        prev.map(p =>
          p.id === drag.panelId
            ? { ...p, pos: { x: drag.origX + dx, y: drag.origY + dy } }
            : p
        )
      )
    }

    const onMouseUp = () => { draggingRef.current = null }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  const startDrag = (panelId: string, e: React.MouseEvent) => {
    const panel = openPanels.find(p => p.id === panelId)
    if (!panel) return
    e.preventDefault()
    draggingRef.current = {
      panelId,
      startX: e.clientX,
      startY: e.clientY,
      origX: panel.pos.x,
      origY: panel.pos.y,
    }
  }

  const toggleMinimize = (panelId: string) => {
    setOpenPanels(prev =>
      prev.map(p => p.id === panelId ? { ...p, minimized: !p.minimized } : p)
    )
  }

  const closePanel = (panelId: string) => {
    closedPanelIds.current.add(panelId)
    setOpenPanels(prev => prev.filter(p => p.id !== panelId))
  }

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

  const panelBtnStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.1)',
    border: 'none',
    color: 'white',
    borderRadius: 4,
    width: 22,
    height: 22,
    cursor: 'pointer',
    fontSize: 14,
    lineHeight: '22px',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  }

  // Build CSS custom properties from graph theme, falling back to built-in defaults
  const t = graph?.theme
  const themeVars = t ? {
    '--enc-bg':          t.bg,
    '--enc-surface':     t.surface,
    '--enc-text':        t.text,
    '--enc-text-muted':  t.textMuted,
    '--enc-accent':      t.accent,
    '--enc-accent-soft': t.accentSoft,
    '--enc-border':      t.border,
    '--enc-scene-bg':    t.sceneBg,
    '--enc-scene-text':  t.sceneText,
    '--enc-font-body':   t.fontBody,
  } as React.CSSProperties : {}

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--enc-bg, #f9fafb)', ...themeVars }}>
      <style>{`@keyframes pulse { 0%,100%{transform:scale(0.8);opacity:0.4} 50%{transform:scale(1.2);opacity:1} }`}</style>

      {/* Minimal header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 16px',
        background: 'var(--enc-surface, white)',
        borderBottom: '1px solid var(--enc-border, #e5e7eb)',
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

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
          {graph?.name && (
            <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {graph.name}
            </div>
          )}
          {isGenerating && (
            <div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              {[0,1,2].map(i => (
                <div key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: '#f59e0b', animation: `pulse 1s ease-in-out ${i * 0.15}s infinite` }} />
              ))}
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

        {execState && execState.xp > 0 && (
          <div style={{
            fontSize: 11, fontWeight: 700, color: '#059669',
            background: '#d1fae5', borderRadius: 20, padding: '2px 10px',
            border: '1px solid #6ee7b7', letterSpacing: '0.02em',
          }}>
            ⚡ {execState.xp} XP
          </div>
        )}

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

      {/* Narrative scroll — scroll lives on the outer div so theatre mode can break out of max-width */}
      <div style={{ flex: 1, overflowY: 'auto', fontFamily: 'var(--enc-font-body, Georgia, serif)' }}>
        <div style={{
          padding: '32px 24px',
          maxWidth: 720, margin: '0 auto', width: '100%',
          boxSizing: 'border-box',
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
      </div>

      {/* Completion / stuck panel */}
      {hasPendingRestart && status === 'awaiting_input' && (
        <div style={{ background: 'white', borderTop: '1px solid #e5e7eb', flexShrink: 0 }}>
          <div style={{ maxWidth: 720, margin: '0 auto', padding: '16px 24px' }}>
            {!pendingRestartIsStuck && execState ? (
              /* ── Achievement card ── */
              <div style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
                borderRadius: 12, padding: '20px 24px',
                display: 'flex', flexDirection: 'column', gap: 12,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ fontSize: 22 }}>✦</div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: 'white', letterSpacing: '-0.01em' }}>
                      {graph?.name ?? 'Chapter'} — Complete
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      The story doesn't end here.
                    </div>
                  </div>
                  {execState.xp > 0 && (
                    <div style={{
                      marginLeft: 'auto', background: '#059669', color: 'white',
                      borderRadius: 20, padding: '4px 14px', fontSize: 13, fontWeight: 800,
                    }}>
                      +{execState.xp} XP
                    </div>
                  )}
                </div>

                {execState.conceptsLearned.filter(Boolean).length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {execState.conceptsLearned.filter(Boolean).map((c, i) => (
                      <div key={i} style={{
                        background: 'rgba(99,102,241,0.25)', color: '#a5b4fc',
                        borderRadius: 20, padding: '2px 10px', fontSize: 11, fontWeight: 600,
                        border: '1px solid rgba(99,102,241,0.4)',
                      }}>
                        {c}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  onClick={continueLesson}
                  style={{
                    marginTop: 4,
                    padding: '10px 20px',
                    background: '#6366f1', color: 'white',
                    border: 'none', borderRadius: 8,
                    fontSize: 14, fontWeight: 600, cursor: 'pointer',
                    letterSpacing: '0.02em', alignSelf: 'flex-start',
                  }}
                >
                  Continue the story →
                </button>
              </div>
            ) : (
              /* ── Stuck — simpler nudge ── */
              <button
                onClick={continueLesson}
                style={{
                  width: '100%', padding: '10px 20px',
                  background: '#f3f4f6', color: '#374151',
                  border: '1px solid #d1d5db', borderRadius: 8,
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                }}
              >
                Try a different path →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Input — styled as a script line, not a chat box */}
      <div style={{ background: 'var(--enc-surface, white)', borderTop: '1px solid var(--enc-border, #e5e7eb)', flexShrink: 0 }}>
      <div style={{ padding: '12px 24px 16px', maxWidth: 720, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
        {status === 'awaiting_input' && (
          <div style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '0.12em',
            textTransform: 'uppercase', color: 'var(--enc-accent, #6366f1)', marginBottom: 6,
          }}>
            {studentName}
          </div>
        )}

        {/* Suggested replies — hidden when a choice block is already providing options */}
        {suggestedReplies.length > 0 && status === 'awaiting_input' && !hasActiveChoiceBlock && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {suggestedReplies.map((reply, i) => (
              <button
                key={i}
                onClick={() => sendMessage(reply)}
                style={{
                  background: 'var(--enc-accent-soft, #f5f3ff)',
                  border: '1px solid color-mix(in srgb, var(--enc-accent, #6366f1) 40%, transparent)',
                  borderRadius: 20,
                  padding: '4px 12px',
                  fontSize: 12,
                  fontFamily: 'var(--enc-font-body, Georgia, serif)',
                  fontStyle: 'italic',
                  color: 'var(--enc-accent, #5b21b6)',
                  cursor: 'pointer',
                  lineHeight: 1.5,
                  transition: 'background 0.12s, border-color 0.12s',
                  whiteSpace: 'nowrap',
                  maxWidth: 220,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={reply}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--enc-accent-soft, #ede9fe)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--enc-accent-soft, #f5f3ff)' }}
              >
                {reply}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              status !== 'awaiting_input' ? '' :
              hasActiveGate ? 'Share your thinking…' :
              'Ask anything, or say what you see…'
            }
            disabled={status !== 'awaiting_input'}
            rows={2}
            style={{
              flex: 1, resize: 'none',
              border: 'none',
              borderBottom: `1px solid ${status === 'awaiting_input' ? 'var(--enc-accent, rgba(99,102,241,0.5))' : 'var(--enc-border, #e5e7eb)'}`,
              padding: '6px 0', fontSize: 14,
              fontFamily: 'var(--enc-font-body, Georgia, serif)',
              fontStyle: 'italic',
              outline: 'none', lineHeight: 1.6,
              background: 'transparent',
              color: status !== 'awaiting_input' ? 'var(--enc-text-muted, #9ca3af)' : 'var(--enc-text, #111827)',
              transition: 'border-color 0.2s',
            }}
          />
          <button
            onClick={handleSend}
            disabled={status !== 'awaiting_input' || !input.trim()}
            style={{
              background: 'none',
              color: status !== 'awaiting_input' || !input.trim() ? 'var(--enc-text-muted, #374151)' : 'var(--enc-accent, #6366f1)',
              border: 'none', cursor: 'pointer',
              fontSize: 18, padding: '6px 4px',
              transition: 'color 0.15s',
            }}
          >→</button>
        </div>
      </div>
      </div>

      {/* Simulation panel */}
      {activeSimulation && (
        <SimulationPanel
          simType={activeSimulation.simType}
          simConfig={activeSimulation.simConfig}
          onSubmit={submitSimulation}
        />
      )}

      {/* Floating app panels */}
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 100 }}>
        {openPanels.map(panel => (
          <div
            key={panel.id}
            style={{
              position: 'absolute',
              left: panel.pos.x,
              top: panel.pos.y,
              pointerEvents: 'all',
              width: 380,
              boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
              borderRadius: 10,
              overflow: 'hidden',
              border: '1px solid #374151',
            }}
          >
            {/* Title bar */}
            <div
              onMouseDown={(e) => startDrag(panel.id, e)}
              style={{
                background: '#1f2937',
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: 'grab',
                userSelect: 'none',
              }}
            >
              <span style={{ color: 'white', fontSize: 12, fontWeight: 600 }}>♟ Chess</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => toggleMinimize(panel.id)} style={panelBtnStyle}>–</button>
                <button onClick={() => closePanel(panel.id)} style={panelBtnStyle}>×</button>
              </div>
            </div>

            {/* Content */}
            {!panel.minimized && (
              <ChessPanel
                block={panel.data}
                onMove={(fen, san) => {
                  if (panel.data.analyzeOnMove) handleChessMove(fen, san)
                }}
                onPositionChange={updateChessFen}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
