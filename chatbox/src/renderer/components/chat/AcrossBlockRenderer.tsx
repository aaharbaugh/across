import type { BlockDefinition } from '@shared/across/types'

// ─── Character color palette ───────────────────────────────────────────────────
// Consistent colors per speaker — derived from name if no explicit color given

const SPEAKER_PALETTE = [
  '#b45309', // amber-700  (warm, authoritative)
  '#0369a1', // sky-700    (cool, intellectual)
  '#6d28d9', // violet-700 (mysterious)
  '#065f46', // emerald-800 (earthy, grounded)
  '#9d174d', // pink-800   (dramatic)
  '#1e40af', // blue-800   (classic)
  '#92400e', // orange-800 (fiery)
  '#3730a3', // indigo-800 (regal)
]

function speakerColor(name: string, override?: string): string {
  if (override) return override
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0
  return SPEAKER_PALETTE[Math.abs(hash) % SPEAKER_PALETTE.length]
}

// ─── Individual block renderers ────────────────────────────────────────────────

function SceneHeaderBlock({ block }: { block: Extract<BlockDefinition, { type: 'scene_header' }> }) {
  return (
    <div style={{
      margin: '4px -16px 16px -16px',
      padding: '20px 20px 16px',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
      borderRadius: '12px 12px 4px 4px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Subtle texture line */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 2,
        background: 'linear-gradient(90deg, #6366f1, #0ea5e9, #6366f1)',
        opacity: 0.7,
      }} />
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6366f1', marginBottom: 6 }}>
        {block.year}
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: 'white', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
        {block.location}
      </div>
      {block.subtitle && (
        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 5, letterSpacing: '0.04em' }}>
          {block.subtitle}
        </div>
      )}
    </div>
  )
}

function TextBlock({ block }: { block: Extract<BlockDefinition, { type: 'text' }> }) {
  // Minimal markdown: bold, italic, inline code
  const html = (block.content ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code style="background:#f3f4f6;padding:1px 4px;border-radius:3px;font-family:monospace">$1</code>')
    .replace(/\n/g, '<br/>')
  return (
    <div
      style={{ fontSize: 14, lineHeight: 1.7, color: '#111827', marginBottom: 4 }}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: controlled markdown render
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

function CharacterBlock({ block }: { block: Extract<BlockDefinition, { type: 'character' }> }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' }}>
      <div style={{
        width: 56, height: 56, borderRadius: '50%',
        background: '#e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 24, overflow: 'hidden', flexShrink: 0,
        border: '2px solid #d1d5db',
      }}>
        {/* TODO: replace with actual image when asset system is ready */}
        <span style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center', lineHeight: 1.2 }}>
          {block.imageKey}
        </span>
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{block.name}</div>
        {block.title && <div style={{ fontSize: 12, color: '#6b7280' }}>{block.title}</div>}
      </div>
    </div>
  )
}

function ImageBlock({ block }: { block: Extract<BlockDefinition, { type: 'image' }> }) {
  return (
    <div style={{ margin: '8px 0' }}>
      <div style={{
        background: '#f3f4f6', borderRadius: 8, padding: '20px 0',
        textAlign: 'center', color: '#9ca3af', fontSize: 12,
        border: '1px dashed #d1d5db',
      }}>
        [{block.imageKey}]
      </div>
      {block.caption && (
        <div style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center', marginTop: 4 }}>
          {block.caption}
        </div>
      )}
    </div>
  )
}

function ChessBoardBlock({ block }: { block: Extract<BlockDefinition, { type: 'chess_board' }> }) {
  const fen = block.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  // Parse FEN into an 8×8 grid
  const rows = fen.split(' ')[0].split('/')
  const board = rows.map((row) => {
    const cells: string[] = []
    for (const ch of row) {
      const n = parseInt(ch, 10)
      if (!isNaN(n)) {
        for (let i = 0; i < n; i++) cells.push('')
      } else {
        cells.push(ch)
      }
    }
    return cells
  })

  const pieceSymbols: Record<string, string> = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
  }

  return (
    <div style={{ margin: '8px 0' }}>
      <div style={{ display: 'inline-block', border: '2px solid #374151', borderRadius: 4, overflow: 'hidden' }}>
        {board.map((row, ri) => (
          <div key={ri} style={{ display: 'flex' }}>
            {row.map((piece, ci) => {
              const light = (ri + ci) % 2 === 0
              return (
                <div key={ci} style={{
                  width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: light ? '#f0d9b5' : '#b58863',
                  fontSize: 22, lineHeight: 1, userSelect: 'none',
                  color: piece === piece.toUpperCase() && piece ? '#1a1a1a' : '#4a4a4a',
                }}>
                  {piece ? pieceSymbols[piece] ?? piece : ''}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {block.caption && (
        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>{block.caption}</div>
      )}
    </div>
  )
}

function ChoiceBlock({
  block,
  onChoice,
}: {
  block: Extract<BlockDefinition, { type: 'choice' }>
  onChoice?: (variableName: string, value: string) => void
}) {
  const active = !!onChoice
  const options = Array.isArray(block.options) ? block.options : []
  return (
    <div style={{ margin: '8px 0' }}>
      {block.prompt && (
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: active ? '#374151' : '#9ca3af' }}>
          {block.prompt}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {options.map((opt) => (
          <button
            key={opt.value}
            disabled={!active}
            onClick={() => onChoice?.(block.variableName, opt.value)}
            style={{
              textAlign: 'left', padding: '8px 14px', borderRadius: 6, fontSize: 13,
              cursor: active ? 'pointer' : 'default',
              border: `1px solid ${active ? '#d1d5db' : '#e5e7eb'}`,
              background: active ? 'white' : '#f9fafb',
              color: active ? '#111827' : '#9ca3af',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => { if (active) (e.currentTarget as HTMLButtonElement).style.background = '#f0f9ff' }}
            onMouseLeave={(e) => { if (active) (e.currentTarget as HTMLButtonElement).style.background = 'white' }}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const INFO_CARD_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  accent:  { bg: '#eff6ff', border: '#3b82f6', text: '#1d4ed8' },
  success: { bg: '#f0fdf4', border: '#22c55e', text: '#15803d' },
  warning: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e' },
  error:   { bg: '#fef2f2', border: '#ef4444', text: '#991b1b' },
}

function InfoCardBlock({ block }: { block: Extract<BlockDefinition, { type: 'info_card' }> }) {
  const variant = block.variant ?? 'accent'
  const colors = INFO_CARD_COLORS[variant] ?? INFO_CARD_COLORS.accent
  return (
    <div style={{
      background: colors.bg, border: `1px solid ${colors.border}`, borderLeft: `4px solid ${colors.border}`,
      borderRadius: 6, padding: '10px 14px', margin: '8px 0',
    }}>
      <div style={{ fontWeight: 700, fontSize: 13, color: colors.text, marginBottom: 4 }}>{block.title}</div>
      <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.5 }}>{block.body}</div>
    </div>
  )
}

function ProgressBlock({ block }: { block: Extract<BlockDefinition, { type: 'progress' }> }) {
  const pct = Math.min(100, Math.max(0, (block.current / block.max) * 100))
  return (
    <div style={{ margin: '8px 0' }}>
      {block.label && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6b7280', marginBottom: 4 }}>
          <span>{block.label}</span>
          <span>{block.current} / {block.max}</span>
        </div>
      )}
      <div style={{ height: 8, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${pct}%`, borderRadius: 4,
          background: 'linear-gradient(90deg, #0ea5e9, #6366f1)',
          transition: 'width 0.4s ease',
        }} />
      </div>
    </div>
  )
}

function DividerBlock() {
  return <hr style={{ border: 'none', borderTop: '1px solid #e5e7eb', margin: '8px 0' }} />
}

function DialogueBlock({ block }: { block: Extract<BlockDefinition, { type: 'dialogue' }> }) {
  const color = speakerColor(block.speaker ?? '?', block.color)
  // Escape HTML then apply light markdown (bold/italic only — no code in dialogue)
  const html = (block.text ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br/>')
  return (
    <div style={{
      margin: '10px 0',
      paddingLeft: 12,
      borderLeft: `3px solid ${color}`,
    }}>
      <div style={{
        fontSize: 10, fontWeight: 700, letterSpacing: '0.08em',
        textTransform: 'uppercase', color, marginBottom: 4,
      }}>
        {block.speaker}
      </div>
      <div
        style={{
          fontSize: 14, lineHeight: 1.65, color: '#1f2937',
          fontStyle: 'italic',
        }}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: controlled render
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  )
}

// ─── Main renderer ─────────────────────────────────────────────────────────────

export interface AcrossBlockRendererProps {
  blocks: BlockDefinition[]
  onChoice?: (variableName: string, value: string) => void
}

export function AcrossBlockRenderer({ blocks, onChoice }: AcrossBlockRendererProps) {
  return (
    <div style={{ margin: '4px 0' }}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'scene_header': return <SceneHeaderBlock key={i} block={block} />
          case 'text':      return <TextBlock key={i} block={block} />
          case 'character': return <CharacterBlock key={i} block={block} />
          case 'image':     return <ImageBlock key={i} block={block} />
          case 'chess_board': return <ChessBoardBlock key={i} block={block} />
          case 'choice':    return <ChoiceBlock key={i} block={block} onChoice={onChoice} />
          case 'info_card': return <InfoCardBlock key={i} block={block} />
          case 'progress':  return <ProgressBlock key={i} block={block} />
          case 'divider':   return <DividerBlock key={i} />
          case 'dialogue':  return <DialogueBlock key={i} block={block} />
          case 'chess_game': return (
            <div key={i} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: '#1a1a2e', color: '#94a3b8', borderRadius: 6,
              padding: '6px 12px', fontSize: 12, margin: '4px 0',
            }}>
              ♟ <span style={{ color: 'white', fontWeight: 600 }}>Chess board active</span>
              {block.caption && <span>· {block.caption}</span>}
            </div>
          )
          default:          return null
        }
      })}
    </div>
  )
}
