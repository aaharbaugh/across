import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useNodes,
  useReactFlow,
  type EdgeProps,
} from '@xyflow/react'
import { useState } from 'react'

// ─── Smart path calculation ────────────────────────────────────────────────────

/**
 * For forward edges (source above target): orthogonal step path.
 * For backward edges (gate-fail loops): route around the right side of all nodes
 * using only horizontal/vertical segments — no curves.
 */
function useSmartPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourcePosition: EdgeProps['sourcePosition'],
  targetPosition: EdgeProps['targetPosition'],
) {
  const nodes = useNodes()

  const isBackward = targetY < sourceY - 20

  if (!isBackward) {
    const [path, lx, ly] = getSmoothStepPath({
      sourceX, sourceY, sourcePosition,
      targetX, targetY, targetPosition,
      borderRadius: 0,
    })
    return { path, labelX: lx, labelY: ly }
  }

  // Find the right boundary across ALL nodes so we clear them all
  let rightBound = Math.max(sourceX, targetX) + 20
  for (const n of nodes) {
    const w = (n.measured?.width ?? 260)
    const nodeRight = n.position.x + w
    if (nodeRight > rightBound) rightBound = nodeRight
  }
  const offset = rightBound + 48
  const midY = (sourceY + targetY) / 2

  // Orthogonal: down a bit → right to offset → up to target row → back in
  const exitY = sourceY + 20
  const entryY = targetY - 20

  const path = [
    `M ${sourceX} ${sourceY}`,
    `L ${sourceX} ${exitY}`,
    `L ${offset} ${exitY}`,
    `L ${offset} ${entryY}`,
    `L ${targetX} ${entryY}`,
    `L ${targetX} ${targetY}`,
  ].join(' ')

  return { path, labelX: offset, labelY: midY }
}

// ─── Component ─────────────────────────────────────────────────────────────────

export function ConditionEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
  style,
}: EdgeProps) {
  const { setEdges, deleteElements } = useReactFlow()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState((data?.condition as string) ?? '')

  const condition = (data?.condition as string) ?? ''

  const { path, labelX, labelY } = useSmartPath(
    sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  )

  const commit = () => {
    setEdges((eds) => eds.map((e) => (e.id === id ? { ...e, data: { ...e.data, condition: draft } } : e)))
    setEditing(false)
  }

  const cancel = () => {
    setDraft(condition)
    setEditing(false)
  }

  const remove = (e: React.MouseEvent) => {
    e.stopPropagation()
    deleteElements({ edges: [{ id }] })
  }

  return (
    <>
      <BaseEdge path={path} markerEnd={markerEnd} style={{ ...style, strokeWidth: 2 }} />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            zIndex: 10,
          }}
          className="nodrag nopan"
        >
          {editing ? (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 4,
              background: 'white', border: '1px solid #d1d5db',
              borderRadius: 6, padding: '3px 6px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            }}>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="condition expression…"
                style={{ width: 220, fontSize: 11, border: 'none', outline: 'none', fontFamily: 'monospace' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commit()
                  if (e.key === 'Escape') cancel()
                }}
                autoFocus
              />
              <button onClick={commit} style={btnStyle('#22c55e')}>✓</button>
              <button onClick={cancel} style={btnStyle('#6b7280')}>✗</button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <button
                onClick={() => { setDraft(condition); setEditing(true) }}
                style={{
                  background: condition ? '#f0fdf4' : 'white',
                  border: `1px ${condition ? 'solid #22c55e' : 'dashed #d1d5db'}`,
                  borderRadius: 4, padding: '1px 6px', fontSize: 10, cursor: 'pointer',
                  color: condition ? '#15803d' : '#9ca3af',
                  fontFamily: 'monospace', maxWidth: 180,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}
                title={condition || 'Click to add wire condition'}
              >
                {condition || 'if…'}
              </button>
              <button onClick={remove} style={{ ...btnStyle('#ef4444'), fontSize: 9, padding: '1px 4px' }}>×</button>
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  )
}

function btnStyle(color: string): React.CSSProperties {
  return {
    background: color, color: 'white', border: 'none',
    borderRadius: 4, padding: '2px 6px', cursor: 'pointer',
    fontSize: 11, fontWeight: 600,
  }
}
