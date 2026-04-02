import { Handle, Position, useReactFlow, type NodeProps } from '@xyflow/react'
import { useContext } from 'react'
import { DeclaredVarsContext } from './context'

// ─── Color palette ─────────────────────────────────────────────────────────────

export const NODE_COLORS: Record<string, string> = {
  scene:     '#0ea5e9',  // sky blue — primary content node
  gate:      '#ec4899',  // pink — waits for student input, evaluates pass condition
  xp:        '#f59e0b',  // amber
  end:       '#ef4444',  // red
  tool_call: '#f97316',  // orange — advanced
  image:     '#14b8a6',  // teal — advanced
  chess_game: '#7c3aed', // violet — interactive chess game
  start:     '#22c55e',  // green — auto-placed
  condition: '#eab308',  // yellow — legacy, not shown in toolbar
}

export const NODE_LABELS: Record<string, string> = {
  scene:     'Scene',
  gate:      'Gate',
  xp:        'XP',
  end:       'End',
  tool_call: 'Tool Call',
  image:      'Image',
  chess_game: 'Chess Game',
  start:      'Start',
  condition: 'Condition',
}

// ─── Shared wrapper ─────────────────────────────────────────────────────────────

function NodeWrapper({
  type,
  hasTarget = true,
  hasSource = true,
  children,
}: {
  type: string
  hasTarget?: boolean
  hasSource?: boolean
  children?: React.ReactNode
}) {
  const color = NODE_COLORS[type] ?? '#6b7280'
  return (
    <div style={{
      background: 'white',
      border: `2px solid ${color}`,
      borderRadius: 8,
      minWidth: 240,
      maxWidth: 300,
      boxShadow: '0 2px 10px rgba(0,0,0,0.12)',
      fontFamily: 'system-ui, sans-serif',
      fontSize: 12,
    }}>
      {hasTarget && (
        <Handle
          type="target"
          position={Position.Top}
          style={{ background: color, width: 14, height: 14, top: -7, border: '2px solid white', boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }}
        />
      )}
      <div style={{ background: color, color: 'white', padding: '4px 10px', borderRadius: '6px 6px 0 0', fontWeight: 700, fontSize: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
        {NODE_LABELS[type] ?? type}
      </div>
      {children && (
        <div style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {children}
        </div>
      )}
      {hasSource && (
        <Handle
          type="source"
          position={Position.Bottom}
          style={{ background: color, width: 14, height: 14, bottom: -7, border: '2px solid white', boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }}
        />
      )}
    </div>
  )
}

// ─── Shared field helpers ───────────────────────────────────────────────────────

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10, color: '#6b7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{children}</div>
}

function FieldHint({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10, color: '#9ca3af', fontStyle: 'italic' }}>{children}</div>
}

const textareaStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', resize: 'vertical', border: '1px solid #e5e7eb',
  borderRadius: 4, padding: '4px 6px', fontSize: 11, fontFamily: 'system-ui, sans-serif',
  minHeight: 54, outline: 'none',
}

const codeStyle: React.CSSProperties = {
  ...textareaStyle, fontFamily: 'monospace', fontSize: 11, background: '#f9fafb',
}

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', border: '1px solid #e5e7eb',
  borderRadius: 4, padding: '3px 6px', fontSize: 11, outline: 'none',
}

// ─── Scope hint (used in gate + condition nodes) ────────────────────────────────

function ScopeHint({ vars }: { vars: import('./context').DeclaredVariable[] }) {
  const builtins = ['xp', 'attempts', 'flags']
  const declared = vars.filter((v) => v.name).map((v) => `variables.${v.name}`)
  const all = [...builtins, ...declared]
  return (
    <div style={{ padding: '4px 6px', background: '#f9fafb', borderRadius: 4, fontSize: 10, color: '#6b7280', lineHeight: 1.8 }}>
      <span style={{ fontWeight: 600, color: '#9ca3af' }}>scope: </span>
      {all.map((name, i) => (
        <span key={name}>
          <code style={{ background: '#f3f4f6', borderRadius: 2, padding: '0 3px', fontFamily: 'monospace', color: '#374151' }}>{name}</code>
          {i < all.length - 1 ? ' · ' : ''}
        </span>
      ))}
    </div>
  )
}

// ─── Node components ────────────────────────────────────────────────────────────

export function StartNode(_props: NodeProps) {
  return (
    <NodeWrapper type="start" hasTarget={false}>
      <FieldHint>Entry point — no incoming wires</FieldHint>
    </NodeWrapper>
  )
}

export function EndNode(_props: NodeProps) {
  return (
    <NodeWrapper type="end" hasSource={false}>
      <FieldHint>Encounter complete</FieldHint>
    </NodeWrapper>
  )
}

export function SceneNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { prompt?: string }
  return (
    <NodeWrapper type="scene">
      <FieldLabel>Scene prompt</FieldLabel>
      <FieldHint>Describe the challenge. Claude returns rich content blocks — text, chess boards, choices, etc. Use {'{{variable}}'} to interpolate state.</FieldHint>
      <textarea
        className="nodrag nowheel"
        style={{ ...textareaStyle, minHeight: 80 }}
        placeholder="You meet Bobby Fischer in 1972. He challenges {{name}} to explain the key strategic idea behind the Sicilian Defense…"
        value={d.prompt ?? ''}
        onChange={(e) => updateNodeData(id, { prompt: e.target.value })}
      />
    </NodeWrapper>
  )
}

const REGISTERED_TOOLS: Array<{ name: string; hint: string; defaultArgs: string }> = [
  {
    name: 'lichess_daily_puzzle',
    hint: 'Sets: puzzleFen, puzzleId, puzzleRating, puzzleThemes',
    defaultArgs: '{}',
  },
  {
    name: 'lichess_puzzle_by_theme',
    hint: 'Sets: puzzleFen, puzzleId, puzzleRating, puzzleThemes',
    defaultArgs: '{ "theme": "fork", "difficulty": "normal" }',
  },
  {
    name: 'lichess_cloud_eval',
    hint: 'Sets: evalScore, evalDepth, evalBestMove — needs args.fen',
    defaultArgs: '{ "fen": "{{puzzleFen}}" }',
  },
]

export function ToolCallNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { toolName?: string; toolArgs?: string }
  const meta = REGISTERED_TOOLS.find((t) => t.name === d.toolName)
  return (
    <NodeWrapper type="tool_call">
      <FieldLabel>Tool</FieldLabel>
      <select
        className="nodrag"
        style={{ ...inputStyle, cursor: 'pointer' }}
        value={d.toolName ?? ''}
        onChange={(e) => {
          const t = REGISTERED_TOOLS.find((x) => x.name === e.target.value)
          updateNodeData(id, { toolName: e.target.value, toolArgs: t?.defaultArgs ?? '{}' })
        }}
      >
        <option value="">— select a tool —</option>
        {REGISTERED_TOOLS.map((t) => (
          <option key={t.name} value={t.name}>{t.name}</option>
        ))}
      </select>
      {meta && <FieldHint>{meta.hint}</FieldHint>}
      <FieldLabel>Args (JSON)</FieldLabel>
      <textarea className="nodrag nowheel" style={codeStyle} placeholder='{}' value={d.toolArgs ?? '{}'} onChange={(e) => updateNodeData(id, { toolArgs: e.target.value })} />
    </NodeWrapper>
  )
}

export function ConditionNode(_props: NodeProps) {
  const vars = useContext(DeclaredVarsContext)
  return (
    <NodeWrapper type="condition">
      <FieldHint>Pure routing — add conditions to outgoing wires below</FieldHint>
      <ScopeHint vars={vars} />
    </NodeWrapper>
  )
}

export function GateNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const vars = useContext(DeclaredVarsContext)
  const d = data as { passCondition?: string; rubric?: string; maxAttempts?: number }
  return (
    <NodeWrapper type="gate">
      <FieldLabel>Rubric</FieldLabel>
      <FieldHint>What the student must demonstrate — evaluated blindly, never shown to the narrative AI.</FieldHint>
      <textarea
        className="nodrag nowheel"
        style={{ ...textareaStyle, minHeight: 64 }}
        placeholder="Student should identify the tactical motif by name and explain why it wins material."
        value={d.rubric ?? ''}
        onChange={(e) => updateNodeData(id, { rubric: e.target.value })}
      />
      <FieldLabel>Pass condition</FieldLabel>
      <FieldHint>JS expression. Rubric injects: eval_confidence · eval_accuracy · eval_creativity · eval_reasoning</FieldHint>
      <textarea className="nodrag nowheel" style={codeStyle} placeholder="variables.eval_accuracy > 0.7" value={d.passCondition ?? ''} onChange={(e) => updateNodeData(id, { passCondition: e.target.value })} />
      <ScopeHint vars={vars} />
      <FieldLabel>Max attempts</FieldLabel>
      <input className="nodrag" type="number" style={{ ...inputStyle, width: 80 }} value={d.maxAttempts ?? 3} min={1} onChange={(e) => updateNodeData(id, { maxAttempts: Number(e.target.value) })} />
    </NodeWrapper>
  )
}

export function XPNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { amount?: number; concept?: string }
  return (
    <NodeWrapper type="xp">
      <FieldLabel>Amount</FieldLabel>
      <input className="nodrag" type="number" style={{ ...inputStyle, width: 80 }} value={d.amount ?? 100} min={0} onChange={(e) => updateNodeData(id, { amount: Number(e.target.value) })} />
      <FieldLabel>Concept learned</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. tactical calculation" value={d.concept ?? ''} onChange={(e) => updateNodeData(id, { concept: e.target.value })} />
    </NodeWrapper>
  )
}

export function ImageNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { imageKey?: string }
  return (
    <NodeWrapper type="image">
      <FieldLabel>Image key</FieldLabel>
      <FieldHint>Auto-advances after display</FieldHint>
      <input className="nodrag" style={inputStyle} placeholder="e.g. fischer_reykjavik" value={d.imageKey ?? ''} onChange={(e) => updateNodeData(id, { imageKey: e.target.value })} />
    </NodeWrapper>
  )
}

export function ChessGameNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { fen?: string; caption?: string; analyzeOnMove?: boolean; playerColor?: 'w' | 'b' }
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  return (
    <NodeWrapper type="chess_game">
      <FieldLabel>Starting FEN</FieldLabel>
      <FieldHint>Leave blank for the standard starting position.</FieldHint>
      <input className="nodrag" style={inputStyle} placeholder={START_FEN} value={d.fen ?? ''} onChange={(e) => updateNodeData(id, { fen: e.target.value })} />
      <FieldLabel>Caption</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. Analyse the position" value={d.caption ?? ''} onChange={(e) => updateNodeData(id, { caption: e.target.value })} />
      <FieldLabel>Player color</FieldLabel>
      <select className="nodrag" style={inputStyle} value={d.playerColor ?? 'w'} onChange={(e) => updateNodeData(id, { playerColor: e.target.value as 'w' | 'b' })}>
        <option value="w">White</option>
        <option value="b">Black</option>
      </select>
      <FieldLabel>Analyse on move</FieldLabel>
      <FieldHint>Send position to AI after each student move.</FieldHint>
      <input className="nodrag" type="checkbox" checked={d.analyzeOnMove ?? false} onChange={(e) => updateNodeData(id, { analyzeOnMove: e.target.checked })} />
    </NodeWrapper>
  )
}

// ─── nodeTypes map ──────────────────────────────────────────────────────────────

export const nodeTypes = {
  scene:     SceneNode,
  tool_call: ToolCallNode,
  condition: ConditionNode,
  gate:      GateNode,
  xp:        XPNode,
  image:      ImageNode,
  chess_game: ChessGameNode,
  start:      StartNode,
  end:       EndNode,
}
