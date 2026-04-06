import { useEffect, useRef, useState } from 'react'
import { NODE_COLORS, NODE_LABELS } from './NodeTypes'

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface GridNode {
  id: string
  type: string
  data: Record<string, unknown>
  row: number
  col: number
  rowSpan: number  // spans this many turn rows
  passRow?: number
  failRow?: number
}

interface StageGridEditorProps {
  nodes: GridNode[]
  rowCount: number
  selectedId: string | null
  onSelect: (id: string | null) => void
  onChange: (nodes: GridNode[], rowCount: number) => void
}

// ─── Column definitions ────────────────────────────────────────────────────────

export interface ColumnDef {
  id: string
  label: string
  icon: string
  color: string
  description: string
  types: string[]
  width: number
}

export const COLUMNS: ColumnDef[] = [
  { id: 'world',     label: 'World',      icon: '🌍', color: '#0d9488', description: 'Scene & setting',    types: ['scene'],                                 width: 190 },
  { id: 'chars',     label: 'Characters', icon: '👤', color: '#6366f1', description: 'Who is present',      types: ['character', 'npc_dialogue'],             width: 180 },
  { id: 'story',     label: 'Story',      icon: '💬', color: '#0ea5e9', description: 'Dialogue',            types: ['npc_dialogue'],                          width: 140 },
  { id: 'image',     label: 'Image',      icon: '🖼', color: '#f97316', description: 'Atmosphere image',    types: ['image'],                                 width: 110 },
  { id: 'challenge', label: 'Challenge',  icon: '◆',  color: '#ec4899', description: 'Gate & assessment',  types: ['gate'],                                  width: 220 },
  { id: 'milestone', label: 'Milestone',  icon: '✦',  color: '#8b5cf6', description: 'Tools & rewards',    types: ['tool_call', 'chess_game', 'simulation'],  width: 180 },
]

// ─── Layout constants ───────────────────────────────────────────────────────────

const ROW_H       = 140   // height of one turn row (px)
const GAP         = 10    // grid gap (px)
const ROW_LABEL_W = 64    // turn label column width
const HEADER_H    = 54    // column header row height
const PAD         = 20    // container padding

// ─── Node metadata ─────────────────────────────────────────────────────────────

const NODE_ICONS: Record<string, string> = {
  scene: '🎬', gate: '◆', xp: '✦', end: '◼', tool_call: '⚙',
  chess_game: '♟', location: '📍', character: '👤', npc_dialogue: '💬', image: '🖼', simulation: '⚗️',
}

const NODE_DESCRIPTIONS: Record<string, string> = {
  location:    'Sets the place & time period',
  character:   'Defines an NPC\'s voice & role',
  scene:       'Setting + narrator prompt for this moment',
  npc_dialogue:'Character speaks to the student',
  chess_game:  'Interactive board the student plays',
  image:       'Full-width atmosphere image',
  gate:        'Evaluates student & grants XP on pass',
  xp:          'Marks a concept as learned',
  tool_call:   'Fetches external data (puzzles etc.)',
  simulation:  'Interactive physics sim — student submits results',
  end:         'Completes the lesson',
}

export function defaultGridNodeData(type: string): Record<string, unknown> {
  switch (type) {
    case 'scene':        return { prompt: '', location: '', year: '', atmosphere: '' }
    case 'tool_call':    return { toolName: '', toolArgs: {} }
    case 'gate':         return { passCondition: '', rubric: '', maxAttempts: 3, conceptTag: '' }
    case 'xp':           return { concept: '' }
    case 'image':        return { prompt: '', imageData: '' }
    case 'chess_game':   return { fen: '', caption: '', analyzeOnMove: false, playerColor: 'w' }
    case 'simulation':   return { simType: 'projectile', description: '', simConfig: {} }
    case 'location':     return { name: '', year: '', atmosphere: '' }
    case 'character':    return { name: '', role: 'mentor', voice: '', agenda: '', mood: 'neutral' }
    case 'npc_dialogue': return { character: '', style: 'socratic', prompt: '' }
    default:             return {}
  }
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

// Is (row, col) covered by a spanning node above it?
function coveredBy(row: number, col: number, nodes: GridNode[], excludeId?: string): boolean {
  return nodes.some(n => n.id !== excludeId && n.col === col && n.row < row && n.row + n.rowSpan > row)
}

function nodeAt(row: number, col: number, nodes: GridNode[]): GridNode | undefined {
  return nodes.find(n => n.row === row && n.col === col)
}

/**
 * Apply a new rowSpan to nodeId, pushing any same-column nodes that now
 * overlap downward (cascading). Returns the updated node list.
 */
function applyResizeWithPush(nodes: GridNode[], nodeId: string, newRowSpan: number): GridNode[] {
  let result = nodes.map(n => n.id === nodeId ? { ...n, rowSpan: newRowSpan } : n)

  // Iteratively resolve overlaps in the same column, top-to-bottom
  let changed = true
  while (changed) {
    changed = false
    const sorted = [...result].sort((a, b) => a.row - b.row)
    for (const n of sorted) {
      const nEnd = n.row + n.rowSpan
      const overlaps = result.filter(m =>
        m.id !== n.id && m.col === n.col && m.row >= n.row && m.row < nEnd
      )
      if (overlaps.length > 0) {
        result = result.map(m =>
          overlaps.some(o => o.id === m.id) ? { ...m, row: nEnd } : m
        )
        changed = true
        break
      }
    }
  }

  return result
}

// Map clientX/Y to grid (row, col) — accounts for container scroll + padding.
// Reads actual rendered column widths from the CSS grid so fr-unit columns
// hit-test correctly regardless of container width.
function hitTest(
  clientX: number, clientY: number,
  containerEl: HTMLElement,
  gridEl: HTMLElement | null,
  rowCount: number,
): { row: number; col: number } | null {
  const rect = containerEl.getBoundingClientRect()
  const relX  = clientX - rect.left + containerEl.scrollLeft - PAD
  const relY  = clientY - rect.top  + containerEl.scrollTop  - PAD

  // Vertical: header row + gap, then turn rows
  const rowArea = relY - (HEADER_H + GAP)
  if (rowArea < 0) return null
  const row = Math.floor(rowArea / (ROW_H + GAP))
  if (row < 0 || row >= rowCount) return null

  // Horizontal: read actual pixel widths from the computed grid template so
  // fr-based columns are measured correctly.
  const colWidths: number[] = gridEl
    ? getComputedStyle(gridEl).gridTemplateColumns.split(' ').map(s => parseFloat(s))
    : [ROW_LABEL_W, ...COLUMNS.map(c => c.width)]

  // colWidths[0] = label column, colWidths[1..N] = content columns
  let xOff = (colWidths[0] ?? ROW_LABEL_W) + GAP
  for (let c = 0; c < COLUMNS.length; c++) {
    const w = colWidths[c + 1] ?? COLUMNS[c].width
    if (relX >= xOff && relX < xOff + w) return { row, col: c }
    xOff += w + GAP
  }
  return null
}

// ─── Content preview ────────────────────────────────────────────────────────────

const dim: React.CSSProperties = { color: '#9ca3af', fontStyle: 'italic' }

function Field({ label, value, color }: { label: string; value: string; color?: string }) {
  if (!value) return null
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'baseline', minWidth: 0 }}>
      <span style={{ fontSize: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9ca3af', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 10, color: color ?? '#374151', lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{value}</span>
    </div>
  )
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ fontSize: 9, fontWeight: 700, background: `${color}20`, color, border: `1px solid ${color}40`, borderRadius: 3, padding: '1px 5px', textTransform: 'uppercase', letterSpacing: '0.05em', flexShrink: 0 }}>
      {label}
    </span>
  )
}

function Excerpt({ text, max = 140 }: { text: string; max?: number }) {
  if (!text) return <span style={dim}>—</span>
  return <span style={{ color: '#374151', fontSize: 10, lineHeight: 1.5 }}>{text.slice(0, max)}{text.length > max ? '…' : ''}</span>
}

function ContentPreview({ node }: { node: GridNode }) {
  const d = node.data

  switch (node.type) {
    case 'scene': {
      const loc  = (d.location as string) || ''
      const yr   = (d.year as string) || ''
      const atm  = (d.atmosphere as string) || ''
      const p    = (d.prompt as string) || ''
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {(loc || yr) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              {loc && <span style={{ fontSize: 10, fontWeight: 700, color: '#0d9488' }}>📍 {loc}</span>}
              {yr  && <Badge label={yr} color="#0d9488" />}
            </div>
          )}
          {atm && <Excerpt text={atm} max={80} />}
          {atm && p && <div style={{ borderTop: '1px solid #f3f4f6', margin: '2px 0' }} />}
          {p ? <Excerpt text={p} max={160} /> : <span style={dim}>no prompt yet</span>}
        </div>
      )
    }

    case 'gate': {
      const rubric  = (d.rubric as string) || ''
      const cond    = (d.passCondition as string) || ''
      const concept = (d.conceptTag as string) || ''
      const attempts = (d.maxAttempts as number) ?? 3
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {rubric ? <Excerpt text={rubric} max={120} /> : <span style={dim}>no rubric yet</span>}
          <div style={{ borderTop: '1px solid #f3f4f6', margin: '1px 0' }} />
          <Field label="condition" value={cond} color="#6b7280" />
          <Field label="attempts" value={String(attempts)} />
          {concept && <Field label="XP" value={concept} color="#8b5cf6" />}
          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <span style={{ fontSize: 9, fontWeight: 700, color: '#16a34a' }}>PASS → {node.passRow !== undefined ? `T${node.passRow + 1}` : 'next'}</span>
            <span style={{ fontSize: 9, fontWeight: 700, color: '#dc2626' }}>FAIL → {node.failRow !== undefined ? `T${node.failRow + 1}` : 'retry'}</span>
          </div>
        </div>
      )
    }

    case 'character': {
      const name   = (d.name as string) || ''
      const role   = (d.role as string) || ''
      const voice  = (d.voice as string) || ''
      const agenda = (d.agenda as string) || ''
      const mood   = (d.mood as string) || ''
      const roleColors: Record<string, string> = { mentor: '#6366f1', antagonist: '#ef4444', peer: '#0ea5e9', witness: '#6b7280' }
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {name ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#1e1b4b' }}>{name}</span>
              {role && <Badge label={role} color={roleColors[role] ?? '#6b7280'} />}
              {mood && mood !== 'neutral' && <Badge label={mood} color="#f59e0b" />}
            </div>
          ) : <span style={dim}>no character yet</span>}
          <Field label="voice" value={voice} />
          <Field label="agenda" value={agenda} />
        </div>
      )
    }

    case 'npc_dialogue': {
      const char  = (d.character as string) || ''
      const style = (d.style as string) || ''
      const p     = (d.prompt as string) || ''
      const styleColors: Record<string, string> = { socratic: '#0ea5e9', demonstration: '#0d9488', challenge: '#ec4899', story: '#8b5cf6' }
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {char ? <span style={{ fontSize: 11, fontWeight: 700, color: '#374151' }}>{char}</span> : <span style={dim}>no character</span>}
            {style && <Badge label={style} color={styleColors[style] ?? '#6b7280'} />}
          </div>
          {p ? <Excerpt text={p} max={140} /> : <span style={dim}>no prompt yet</span>}
        </div>
      )
    }

    case 'chess_game': {
      const fen     = (d.fen as string) || ''
      const caption = (d.caption as string) || ''
      const color   = (d.playerColor as string) === 'b' ? 'Black' : 'White'
      const analyze = (d.analyzeOnMove as boolean) ? 'analysis on' : 'silent'
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <Badge label={`plays ${color}`} color="#374151" />
            <Badge label={analyze} color="#6b7280" />
          </div>
          {caption && <Field label="caption" value={caption} />}
          {fen && <Field label="FEN" value={fen.slice(0, 40) + (fen.length > 40 ? '…' : '')} color="#6b7280" />}
          {!fen && <span style={{ fontSize: 10, color: '#9ca3af' }}>Starting position</span>}
        </div>
      )
    }

    case 'simulation': {
      const simType   = (d.simType as string) || 'projectile'
      const desc      = (d.description as string) || ''
      const cfg       = d.simConfig as Record<string, unknown> | undefined
      const hasConfig = cfg && Object.keys(cfg).length > 0
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <Badge label={simType} color="#8b5cf6" />
            {hasConfig && cfg?.planetName ? <Badge label={String(cfg.planetName)} color="#0d9488" /> : null}
            {hasConfig && cfg?.targetX    ? <Badge label={`${cfg.targetX}m target`} color="#374151" /> : null}
            {!hasConfig && <Badge label="not configured" color="#9ca3af" />}
          </div>
          {desc && <Excerpt text={desc} max={80} />}
        </div>
      )
    }

    case 'image': {
      const prompt    = (d.prompt as string) || ''
      const imageData = (d.imageData as string) || ''
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {imageData
            ? <div style={{ width: '100%', aspectRatio: '2/3', maxHeight: 90, borderRadius: 5, overflow: 'hidden', background: '#1a1a2e' }}>
                <img src={imageData} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </div>
            : <div style={{ width: '100%', aspectRatio: '2/3', maxHeight: 90, borderRadius: 5, background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#d1d5db' }}>🖼</div>
          }
          {prompt && <Excerpt text={prompt} max={80} />}
          {!prompt && <span style={dim}>no prompt yet</span>}
        </div>
      )
    }

    case 'tool_call': {
      const name = (d.toolName as string) || ''
      const argsObj = (d.toolArgs && typeof d.toolArgs === 'object') ? d.toolArgs as Record<string, unknown> : {}
      const argsStr = Object.keys(argsObj).length ? JSON.stringify(argsObj) : ''
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {name ? <span style={{ fontSize: 11, fontWeight: 700, color: '#374151', fontFamily: 'monospace' }}>{name}</span>
                : <span style={dim}>no tool selected</span>}
          {argsStr && (
            <span style={{ fontSize: 9, color: '#6b7280', fontFamily: 'monospace', lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
              {argsStr.slice(0, 120)}{argsStr.length > 120 ? '…' : ''}
            </span>
          )}
        </div>
      )
    }

    case 'xp':
      return (d.concept as string)
        ? <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span style={{ fontSize: 13, color: '#8b5cf6' }}>✦</span><Excerpt text={d.concept as string} max={100} /></div>
        : <span style={dim}>no concept</span>

    case 'end':
      return <div style={{ textAlign: 'center', fontSize: 28, color: '#ef4444', paddingTop: 8 }}>◼</div>

    default:
      return null
  }
}

// ─── Column picker ──────────────────────────────────────────────────────────────

function ColumnPicker({ col, onPick, onClose }: { col: ColumnDef; onPick: (t: string) => void; onClose: () => void }) {
  return (
    <div
      style={{ position: 'absolute', top: 0, left: 0, zIndex: 300, background: 'white', border: `2px solid ${col.color}`, borderRadius: 8, boxShadow: '0 4px 24px rgba(0,0,0,0.18)', padding: 10, minWidth: 170 }}
      onClick={e => e.stopPropagation()}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: col.color }}>{col.icon} {col.label}</span>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 16, padding: 0 }}>×</button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {col.types.map(type => (
          <button key={type} onClick={() => onPick(type)} style={{ background: NODE_COLORS[type] ?? '#6b7280', color: 'white', border: 'none', borderRadius: 5, padding: '6px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            {NODE_ICONS[type] && <span>{NODE_ICONS[type]}</span>}
            {NODE_LABELS[type] ?? type}
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Node card ──────────────────────────────────────────────────────────────────
// height is 100% — CSS Grid span handles the actual size

function NodeCard({
  node, colDef, isSelected, isMoving,
  onSelect, onDelete, onMoveStart, onResizeStart,
}: {
  node: GridNode
  colDef: ColumnDef
  isSelected: boolean
  isMoving: boolean
  onSelect: () => void
  onDelete: () => void
  onMoveStart: (e: React.MouseEvent) => void
  onResizeStart: (e: React.MouseEvent) => void
}) {
  const color     = NODE_COLORS[node.type] ?? colDef.color
  const canResize = true  // always resizable — pushes nodes below down

  return (
    <div
      onClick={e => { e.stopPropagation(); onSelect() }}
      style={{
        height: '100%',          // CSS Grid span controls the actual height
        minHeight: 0,
        background: 'white',
        border: `2px solid ${isSelected ? '#3b82f6' : color}`,
        borderRadius: 8,
        boxShadow: isSelected ? '0 0 0 3px rgba(59,130,246,0.25),0 2px 8px rgba(0,0,0,0.1)' : '0 1px 6px rgba(0,0,0,0.09)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxSizing: 'border-box',
        opacity: isMoving ? 0.3 : 1,
        transition: 'border-color 0.12s, box-shadow 0.12s, opacity 0.1s',
        userSelect: 'none',
      }}
    >
      {/* Drag-to-move handle */}
      <div
        onMouseDown={onMoveStart}
        style={{ background: color, color: 'white', padding: '5px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, cursor: 'grab' }}
      >
        <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ opacity: 0.55, letterSpacing: 2, fontSize: 9 }}>⠿</span>
            {NODE_ICONS[node.type] && <span style={{ fontSize: 12 }}>{NODE_ICONS[node.type]}</span>}
            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{NODE_LABELS[node.type] ?? node.type}</span>
          </span>
          {NODE_DESCRIPTIONS[node.type] && (
            <span style={{ fontSize: 9, opacity: 0.75, paddingLeft: 18, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
              {NODE_DESCRIPTIONS[node.type]}
            </span>
          )}
        </span>
        <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onDelete() }}
          style={{ background: 'rgba(0,0,0,0.25)', border: 'none', borderRadius: 3, color: 'white', cursor: 'pointer', fontSize: 12, padding: '1px 4px', lineHeight: 1, flexShrink: 0 }}>×</button>
      </div>

      {/* Preview */}
      <div style={{ flex: 1, padding: '7px 9px', fontSize: 11, lineHeight: 1.5, overflow: 'hidden', minHeight: 0 }}>
        <ContentPreview node={node} />
      </div>

      {/* Drag-to-resize grip — bottom of card */}
      <div
        onMouseDown={canResize ? onResizeStart : undefined}
        style={{
          height: 16,
          background: canResize ? `${color}20` : 'transparent',
          borderTop: canResize ? `1px solid ${color}40` : '1px solid transparent',
          cursor: canResize ? 'ns-resize' : 'default',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
        title={canResize ? 'Drag down to span more turns' : ''}
      >
        {canResize && <span style={{ color: `${color}80`, fontSize: 9, letterSpacing: 4 }}>━━━</span>}
      </div>
    </div>
  )
}

// ─── Empty cell ─────────────────────────────────────────────────────────────────

function EmptyCell({ colDef, isDropTarget, onAdd }: { colDef: ColumnDef; isDropTarget: boolean; onAdd: (type: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div
      style={{ height: '100%', minHeight: ROW_H, border: `2px dashed ${isDropTarget ? '#3b82f6' : `${colDef.color}44`}`, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: isDropTarget ? 'copy' : 'pointer', position: 'relative', background: isDropTarget ? 'rgba(59,130,246,0.06)' : `${colDef.color}08`, boxSizing: 'border-box', transition: 'border-color 0.1s, background 0.1s' }}
      onClick={e => { e.stopPropagation(); if (!isDropTarget) setOpen(true) }}
      onMouseEnter={e => { if (!isDropTarget) { (e.currentTarget as HTMLElement).style.borderColor = `${colDef.color}88`; (e.currentTarget as HTMLElement).style.background = `${colDef.color}12` } }}
      onMouseLeave={e => { if (!isDropTarget) { (e.currentTarget as HTMLElement).style.borderColor = `${colDef.color}44`; (e.currentTarget as HTMLElement).style.background = `${colDef.color}08` } }}
    >
      {isDropTarget ? <span style={{ fontSize: 24, color: '#3b82f6' }}>↓</span> : <span style={{ fontSize: 24, color: `${colDef.color}66` }}>+</span>}
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 299 }} onClick={e => { e.stopPropagation(); setOpen(false) }} />
          <ColumnPicker col={colDef} onPick={t => { onAdd(t); setOpen(false) }} onClose={() => setOpen(false)} />
        </>
      )}
    </div>
  )
}

// ─── Drag ghost ─────────────────────────────────────────────────────────────────

function DragGhost({ node, x, y }: { node: GridNode; x: number; y: number }) {
  const col   = COLUMNS[node.col] ?? COLUMNS[0]
  const color = NODE_COLORS[node.type] ?? col.color
  return (
    <div style={{ position: 'fixed', left: x - col.width / 2, top: y - 26, width: col.width, pointerEvents: 'none', zIndex: 1000, opacity: 0.88, transform: 'rotate(1.5deg) scale(1.04)', borderRadius: 8, overflow: 'hidden', boxShadow: '0 8px 32px rgba(0,0,0,0.22)', background: 'white', border: `2px solid ${color}` }}>
      <div style={{ background: color, color: 'white', padding: '5px 8px', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
        {NODE_ICONS[node.type] && <span>{NODE_ICONS[node.type]}</span>}
        {NODE_LABELS[node.type] ?? node.type}
      </div>
    </div>
  )
}

// ─── StageGridEditor ────────────────────────────────────────────────────────────

export function StageGridEditor({ nodes, rowCount, selectedId, onSelect, onChange }: StageGridEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const gridRef      = useRef<HTMLDivElement>(null)

  // Drag refs — never stale in window handlers
  const resizingRef = useRef<{ nodeId: string; startY: number; startRowSpan: number; cur: number } | null>(null)
  const movingRef   = useRef<{ nodeId: string; dropTarget: { row: number; col: number } | null } | null>(null)
  const nodesRef    = useRef(nodes);    nodesRef.current    = nodes
  const onChange_   = useRef(onChange); onChange_.current   = onChange
  const rowCountRef = useRef(rowCount); rowCountRef.current = rowCount

  // Visual feedback state
  const [ghostPos,   setGhostPos]   = useState<{ x: number; y: number } | null>(null)
  const [movingId,   setMovingId]   = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ row: number; col: number } | null>(null)

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      // ── Resize ────────────────────────────────────────────────────────────
      if (resizingRef.current) {
        const r     = resizingRef.current
        const dy    = e.clientY - r.startY
        const delta = Math.round(dy / (ROW_H + GAP))
        const node  = nodesRef.current.find(n => n.id === r.nodeId)
        if (!node) return

        const span = Math.max(1, r.startRowSpan + delta)
        if (span !== r.cur) {
          r.cur = span
          const updated = applyResizeWithPush(nodesRef.current, r.nodeId, span)
          // Auto-extend grid if the resize pushes past the current row count
          const minRows = Math.max(rowCountRef.current, ...updated.map(n => n.row + n.rowSpan))
          onChange_.current(updated, minRows)
        }
        return
      }

      // ── Move ──────────────────────────────────────────────────────────────
      if (movingRef.current && containerRef.current) {
        setGhostPos({ x: e.clientX, y: e.clientY })
        const hit = hitTest(e.clientX, e.clientY, containerRef.current, gridRef.current, rowCountRef.current)
        if (hit) {
          const id         = movingRef.current.nodeId
          const movingNode = nodesRef.current.find(n => n.id === id)
          const sameCol    = movingNode ? hit.col === movingNode.col : false
          const occupied   = nodesRef.current.some(n =>
            n.id !== id && n.col === hit.col && n.row <= hit.row && n.row + n.rowSpan > hit.row
          )
          const target = (occupied || !sameCol) ? null : hit
          movingRef.current.dropTarget = target
          setDropTarget(target)
        } else {
          movingRef.current.dropTarget = null
          setDropTarget(null)
        }
      }
    }

    const onMouseUp = (e: MouseEvent) => {
      e.preventDefault()
      if (movingRef.current) {
        const { nodeId, dropTarget: dt } = movingRef.current
        if (dt) {
          onChange_.current(
            nodesRef.current.map(n => n.id === nodeId ? { ...n, row: dt.row, col: dt.col } : n),
            rowCountRef.current,
          )
        }
        movingRef.current = null
        setMovingId(null)
        setGhostPos(null)
        setDropTarget(null)
      }
      resizingRef.current = null
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup',   onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup',   onMouseUp)
    }
  }, [])

  // ── Helpers ────────────────────────────────────────────────────────────────

  const addNode = (row: number, col: number, type: string) => {
    const n: GridNode = { id: crypto.randomUUID(), type, data: defaultGridNodeData(type), row, col, rowSpan: 1 }
    onChange([...nodes, n], rowCount)
    onSelect(n.id)
  }

  const deleteNode = (id: string) => {
    onChange(nodes.filter(n => n.id !== id), rowCount)
    if (selectedId === id) onSelect(null)
  }

  const startResize = (node: GridNode, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    resizingRef.current = { nodeId: node.id, startY: e.clientY, startRowSpan: node.rowSpan, cur: node.rowSpan }
  }

  const startMove = (node: GridNode, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    movingRef.current = { nodeId: node.id, dropTarget: null }
    setMovingId(node.id)
    setGhostPos({ x: e.clientX, y: e.clientY })
  }

  const addRow    = () => onChange(nodes, rowCount + 1)
  const removeRow = () => {
    if (rowCount <= 1) return
    const last = rowCount - 1
    onChange(
      nodes.filter(n => n.row < last).map(n => n.row + n.rowSpan > last ? { ...n, rowSpan: Math.max(1, last - n.row) } : n),
      last,
    )
  }

  // ── CSS Grid dimensions ────────────────────────────────────────────────────
  // Grid layout:
  //   columns: [turn-label]  [col0]  [col1] … [colN]
  //   rows:    [header]  [turn0]  [turn1] …  [turnN]
  //
  // A node at (row r, col c) with rowSpan s → gridRow: r+2 / span s, gridColumn: c+2

  // Use fr units so columns fill available width proportionally.
  // The turn-label column stays fixed; content columns share the rest by weight.
  const gridTemplateColumns = `${ROW_LABEL_W}px ${COLUMNS.map(c => `${c.width}fr`).join(' ')}`
  const gridTemplateRows    = `${HEADER_H}px repeat(${rowCount}, ${ROW_H}px)`
  // Minimum width prevents columns becoming unusably narrow on small screens
  const minGridWidth = COLUMNS.reduce((s, c) => s + c.width, 0) * 0.55 + ROW_LABEL_W

  const movingNode = movingId ? nodes.find(n => n.id === movingId) ?? null : null

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', overflowX: 'auto', overflowY: 'auto', padding: PAD, boxSizing: 'border-box', background: '#f8fafc', cursor: movingId ? 'grabbing' : 'default' }}
      onClick={() => onSelect(null)}
    >
      {/* ── CSS Grid ── */}
      <div ref={gridRef} style={{ display: 'grid', gridTemplateColumns, gridTemplateRows, gap: GAP, minWidth: minGridWidth }}>

        {/* Top-left corner */}
        <div style={{ gridRow: 1, gridColumn: 1 }} />

        {/* Column headers — grid row 1 */}
        {COLUMNS.map((col, c) => (
          <div key={col.id} style={{ gridRow: 1, gridColumn: c + 2, background: col.color, borderRadius: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'white', minWidth: 0 }}>
            <div style={{ fontSize: 16, lineHeight: 1 }}>{col.icon}</div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', marginTop: 2 }}>{col.label}</div>
            <div style={{ fontSize: 9, opacity: 0.75 }}>{col.description}</div>
          </div>
        ))}

        {/* Turn labels — grid column 1, rows 2…N+1 */}
        {Array.from({ length: rowCount }, (_, r) => (
          <div key={`lbl-${r}`} style={{ gridRow: r + 2, gridColumn: 1, background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minWidth: 0, minHeight: 0 }}>
            <span style={{ fontSize: 8, color: '#9ca3af', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Turn</span>
            <span style={{ fontSize: 22, fontWeight: 800, color: '#374151', lineHeight: 1 }}>{r + 1}</span>
          </div>
        ))}

        {/* Nodes — positioned by (row, col, rowSpan) via CSS Grid */}
        {nodes.map(node => (
          <div
            key={node.id}
            style={{ gridRow: `${node.row + 2} / span ${node.rowSpan}`, gridColumn: node.col + 2, minWidth: 0, minHeight: 0 }}
            onClick={e => { e.stopPropagation(); onSelect(node.id) }}
          >
            <NodeCard
              node={node}
              colDef={COLUMNS[node.col] ?? COLUMNS[0]}
              isSelected={selectedId === node.id}
              isMoving={movingId === node.id}
              onSelect={() => onSelect(node.id)}
              onDelete={() => deleteNode(node.id)}
              onMoveStart={e => startMove(node, e)}
              onResizeStart={e => startResize(node, e)}
            />
          </div>
        ))}

        {/* Empty cells — only for positions not occupied or covered */}
        {Array.from({ length: rowCount }, (_, r) =>
          COLUMNS.map((col, c) => {
            if (nodeAt(r, c, nodes)) return null            // has a node
            if (coveredBy(r, c, nodes)) return null         // covered by spanning node
            const isDrop = dropTarget?.row === r && dropTarget?.col === c
            return (
              <div key={`empty-${r}-${c}`} style={{ gridRow: r + 2, gridColumn: c + 2, minWidth: 0, minHeight: 0 }} onClick={e => e.stopPropagation()}>
                <EmptyCell colDef={col} isDropTarget={isDrop} onAdd={type => addNode(r, c, type)} />
              </div>
            )
          })
        )}
      </div>

      {/* Row controls — outside grid */}
      <div style={{ display: 'flex', gap: 8, marginTop: GAP, paddingLeft: ROW_LABEL_W + GAP }}>
        <button onClick={addRow}    style={ctrlBtn('#22c55e')}>+ Turn</button>
        {rowCount > 1 && <button onClick={removeRow} style={ctrlBtn('#ef4444')}>− Turn</button>}
      </div>

      {/* Drag ghost */}
      {ghostPos && movingNode && <DragGhost node={movingNode} x={ghostPos.x} y={ghostPos.y} />}
    </div>
  )
}

function ctrlBtn(color: string): React.CSSProperties {
  return { background: color, color: 'white', border: 'none', borderRadius: 5, padding: '4px 14px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }
}
