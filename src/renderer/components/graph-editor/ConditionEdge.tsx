import {
  EdgeLabelRenderer,
  useEdges,
  useNodes,
  useReactFlow,
  type EdgeProps,
} from '@xyflow/react'
import { useState } from 'react'

// ─── Path calculation ──────────────────────────────────────────────────────────

/**
 * Forward edges: cubic bezier that fans out from the source handle.
 * All edges sharing a source node get a unique lateral offset at the
 * control points, so they spread like fingers rather than overlapping.
 *
 * Backward edges (target above source): orthogonal routing around the right
 * edge of all nodes, each assigned its own lane.
 */
function useSmartPath(
  id: string,
  source: string,
  target: string,
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
) {
  const nodes = useNodes()
  const edges = useEdges()

  const isBackward = targetY < sourceY - 20

  // Fan index: all outgoing edges from this source, sorted by target X for
  // stable ordering (so the fan doesn't shuffle on re-render).
  const sourceEdges = [...edges.filter(e => e.source === source)]
    .sort((a, b) => {
      const na = nodes.find(n => n.id === a.target)
      const nb = nodes.find(n => n.id === b.target)
      return (na?.position.x ?? 0) - (nb?.position.x ?? 0)
    })
  const fanIndex = sourceEdges.findIndex(e => e.id === id)
  const fanCount = sourceEdges.length
  // Spread: ±0 for single edge, ±40 for two, ±40/±0/−40 for three, etc.
  const fanOffset = fanCount > 1
    ? (fanIndex - (fanCount - 1) / 2) * 50
    : 0

  if (!isBackward) {
    const dy = Math.abs(targetY - sourceY)
    const cpDepth = Math.max(60, dy * 0.45)

    // Control points: fan at the mid-section of the curve, not the endpoints
    const cp1x = sourceX + fanOffset * 0.6
    const cp1y = sourceY + cpDepth
    const cp2x = targetX + fanOffset * 0.6
    const cp2y = targetY - cpDepth

    const path = `M ${sourceX} ${sourceY} C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${targetX} ${targetY}`

    // Midpoint of cubic bezier at t = 0.5
    const lx = (sourceX + 3 * cp1x + 3 * cp2x + targetX) / 8
    const ly = (sourceY + 3 * cp1y + 3 * cp2y + targetY) / 8

    // Approximate arc length: chord × 1.2 scaling factor for curves
    const chord = Math.sqrt((targetX - sourceX) ** 2 + (targetY - sourceY) ** 2)
    const pathLength = chord * 1.2 + Math.abs(fanOffset) * 0.4

    return { path, labelX: lx, labelY: ly, pathLength }
  }

  // ── Backward edge: orthogonal lanes on the right side of all nodes ───────────
  let rightBound = Math.max(sourceX, targetX) + 20
  for (const n of nodes) {
    const w = n.measured?.width ?? 260
    const nodeRight = n.position.x + w
    if (nodeRight > rightBound) rightBound = nodeRight
  }

  const backwardEdges = edges.filter(e => {
    const srcNode = nodes.find(n => n.id === e.source)
    const tgtNode = nodes.find(n => n.id === e.target)
    if (!srcNode || !tgtNode) return false
    const srcY = (srcNode.position.y ?? 0) + ((srcNode.measured?.height ?? 80) / 2)
    const tgtY = (tgtNode.position.y ?? 0) + ((tgtNode.measured?.height ?? 80) / 2)
    return tgtY < srcY - 20
  }).sort((a, b) => a.id.localeCompare(b.id))

  const backwardIndex = backwardEdges.findIndex(e => e.id === id)
  const laneX = rightBound + 56 + backwardIndex * 52

  const exitY = sourceY + 24
  const entryY = targetY - 24
  const midY = (exitY + entryY) / 2

  const path = [
    `M ${sourceX} ${sourceY}`,
    `L ${sourceX} ${exitY}`,
    `Q ${sourceX + 12} ${exitY + 12} ${sourceX + 24} ${exitY + 12}`,
    `L ${laneX - 12} ${exitY + 12}`,
    `Q ${laneX} ${exitY + 12} ${laneX} ${exitY + 24}`,
    `L ${laneX} ${entryY - 24}`,
    `Q ${laneX} ${entryY - 12} ${laneX - 12} ${entryY - 12}`,
    `L ${targetX + 24} ${entryY - 12}`,
    `Q ${targetX + 12} ${entryY - 12} ${targetX + 12} ${entryY}`,
    `L ${targetX} ${entryY}`,
    `L ${targetX} ${targetY}`,
  ].join(' ')

  const pathLength =
    Math.abs(exitY - sourceY) +
    Math.abs(laneX - sourceX) +
    Math.abs(entryY - exitY) +
    Math.abs(targetX - laneX) +
    Math.abs(targetY - entryY)

  return { path, labelX: laneX + 16, labelY: midY, pathLength }
}

// ─── Component ─────────────────────────────────────────────────────────────────

export function ConditionEdge({
  id,
  source,
  target,
  sourceHandleId,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  markerEnd,
  style,
}: EdgeProps) {
  const { setEdges, deleteElements } = useReactFlow()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState((data?.condition as string) ?? '')

  const condition = (data?.condition as string) ?? ''

  const { path, labelX, labelY, pathLength } = useSmartPath(
    id, source, target,
    sourceX, sourceY, targetX, targetY,
  )

  // Constant visual speed: 160 px/s
  const SPEED = 160
  const dur = Math.max(0.6, pathLength / SPEED)
  const durStr = `${dur.toFixed(2)}s`

  // Wire color by handle type
  const strokeColor = sourceHandleId === 'pass'
    ? '#22c55e'
    : sourceHandleId === 'fail'
      ? '#ef4444'
      : (style?.stroke as string) ?? '#6366f1'

  const strokeWidth = 2
  const strokeDasharray = sourceHandleId === 'fail' ? '7 4' : undefined

  const commit = () => {
    setEdges(eds => eds.map(e => e.id === id ? { ...e, data: { ...e.data, condition: draft } } : e))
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
      {/* Ghost/halo for easier click target */}
      <path
        d={path}
        stroke="transparent"
        strokeWidth={12}
        fill="none"
        style={{ cursor: 'pointer' }}
      />

      {/* Main edge path */}
      <path
        id={`edge-path-${id}`}
        d={path}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        fill="none"
        markerEnd={markerEnd}
        style={style}
        strokeDasharray={strokeDasharray}
        strokeLinecap="round"
      />

      {/* Subtle glow on pass/fail edges */}
      {(sourceHandleId === 'pass' || sourceHandleId === 'fail') && (
        <path
          d={path}
          stroke={strokeColor}
          strokeWidth={6}
          fill="none"
          opacity={0.15}
          strokeLinecap="round"
          strokeDasharray={strokeDasharray}
        />
      )}

      {/* Two direction arrows chasing each other */}
      {[0, 1].map(i => (
        <path key={i} d="M -6 -3.5 L 6 0 L -6 3.5 Z" fill={strokeColor} opacity={0.85}>
          <animateMotion
            dur={durStr}
            begin={`${i === 0 ? 0 : dur / 2}s`}
            repeatCount="indefinite"
            rotate="auto"
          >
            <mpath href={`#edge-path-${id}`} />
          </animateMotion>
        </path>
      ))}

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
                onChange={e => setDraft(e.target.value)}
                placeholder="condition expression…"
                style={{ width: 220, fontSize: 11, border: 'none', outline: 'none', fontFamily: 'monospace' }}
                onKeyDown={e => {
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
