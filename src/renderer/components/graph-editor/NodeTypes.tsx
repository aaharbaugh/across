import { Handle, Position, useReactFlow, type NodeProps } from '@xyflow/react'
import { useContext } from 'react'
import { Chessboard } from 'react-chessboard'
import { DeclaredVarsContext } from './context'

// ─── Color palette ─────────────────────────────────────────────────────────────

export const NODE_COLORS: Record<string, string> = {
  scene:        '#0ea5e9',  // sky blue — primary content node
  gate:         '#ec4899',  // pink — waits for student input, evaluates pass condition
  xp:           '#8b5cf6',  // violet — concept milestone
  end:          '#ef4444',  // red
  tool_call:    '#f97316',  // orange
  image:        '#14b8a6',  // teal
  chess_game:   '#7c3aed',  // violet — interactive chess game
  simulation:   '#8b5cf6',  // violet — physics sim
  start:        '#22c55e',  // green — auto-placed
  location:     '#0d9488',  // teal
  character:    '#6366f1',  // indigo
  npc_dialogue: '#0ea5e9',  // sky
}

export const NODE_LABELS: Record<string, string> = {
  scene:        'Scene',
  gate:         'Gate',
  xp:           'Concept',
  end:          'End',
  tool_call:    'Tool Call',
  image:        'Image',
  chess_game:   'Chess Game',
  simulation:   'Simulation',
  start:        'Start',
  location:     'Location',
  character:    'Character',
  npc_dialogue: 'NPC Dialogue',
}

const NODE_ICONS: Record<string, string> = {
  scene:        '🎬',
  xp:           '✦',
  tool_call:    '⚙',
  chess_game:   '♟',
  simulation:   '⚗️',
  location:     '📍',
  character:    '👤',
  npc_dialogue: '💬',
}

// ─── Shared wrapper ─────────────────────────────────────────────────────────────

function NodeWrapper({
  type,
  hasTarget = true,
  hasSource = true,
  error = false,
  children,
}: {
  type: string
  hasTarget?: boolean
  hasSource?: boolean
  error?: boolean
  children?: React.ReactNode
}) {
  const color = NODE_COLORS[type] ?? '#6b7280'
  return (
    <div style={{
      background: 'white',
      border: `2px solid ${error ? '#ef4444' : color}`,
      borderRadius: 8,
      minWidth: 240,
      maxWidth: 300,
      boxShadow: error ? '0 2px 10px rgba(239,68,68,0.25)' : '0 2px 10px rgba(0,0,0,0.12)',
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
      <div style={{ background: color, color: 'white', padding: '4px 10px', borderRadius: '6px 6px 0 0', fontWeight: 700, fontSize: 10, letterSpacing: '0.05em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {NODE_ICONS[type] && <span style={{ fontSize: 12 }}>{NODE_ICONS[type]}</span>}
          {NODE_LABELS[type] ?? type}
        </span>
        {error && <span style={{ fontSize: 12, opacity: 0.9 }} title="Required field is empty">⚠</span>}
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
    <div style={{
      background: '#22c55e',
      color: 'white',
      borderRadius: 999,
      padding: '10px 28px',
      fontWeight: 700,
      fontSize: 11,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      boxShadow: '0 2px 8px rgba(34,197,94,0.4)',
      minWidth: 100,
      textAlign: 'center',
      position: 'relative',
    }}>
      ▶ START
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: '#16a34a', width: 12, height: 12, bottom: -6, border: '2px solid white' }}
      />
    </div>
  )
}

export function EndNode(_props: NodeProps) {
  return (
    <div style={{
      background: 'white',
      border: '3px solid #ef4444',
      borderRadius: '50%',
      width: 80,
      height: 80,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      boxShadow: '0 0 0 3px rgba(239,68,68,0.2)',
      position: 'relative',
    }}>
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: '#ef4444', width: 12, height: 12, top: -6, border: '2px solid white' }}
      />
      <div style={{ fontSize: 18, color: '#ef4444' }}>◼</div>
      <div style={{ fontSize: 9, fontWeight: 700, color: '#ef4444', letterSpacing: '0.08em' }}>END</div>
    </div>
  )
}

export function SceneNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { prompt?: string }
  return (
    <NodeWrapper type="scene" error={!d.prompt?.trim()}>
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

// ─── Tool catalogue ─────────────────────────────────────────────────────────────

interface ToolInput {
  key: string
  label: string
  type: 'text' | 'select'
  options?: string[]
  defaultValue?: string
  placeholder?: string
}

interface ToolOutput {
  key: string
  type: 'string' | 'number' | 'string[]' | 'boolean'
  example: string
  description: string
}

interface ToolDefinition {
  name: string
  label: string
  description: string
  inputs: ToolInput[]
  outputs: ToolOutput[]
  defaultArgs: Record<string, string>
}

const TOOL_CATALOGUE: ToolDefinition[] = [
  {
    name: 'lichess_daily_puzzle',
    label: "Lichess · Daily Puzzle",
    description: "Fetches today's Lichess puzzle — no inputs needed.",
    inputs: [],
    outputs: [
      { key: 'puzzleFen',      type: 'string',   example: '"rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 0 6"', description: 'FEN at puzzle start ply' },
      { key: 'puzzleId',       type: 'string',   example: '"pCnFb"',                                  description: 'Lichess puzzle identifier' },
      { key: 'puzzleRating',   type: 'number',   example: '1450',                                     description: 'Puzzle difficulty rating' },
      { key: 'puzzleThemes',   type: 'string[]', example: '["fork", "short"]',                        description: 'Tactical theme tags' },
      { key: 'puzzleSolution', type: 'string[]', example: '["e2e4", "d7d5", "e4d5"]',                 description: 'Solution moves in UCI' },
    ],
    defaultArgs: {},
  },
  {
    name: 'lichess_puzzle_by_theme',
    label: 'Lichess · Puzzle by Theme',
    description: 'Fetches a puzzle filtered by tactical theme and difficulty.',
    inputs: [
      {
        key: 'theme', label: 'Theme', type: 'select',
        options: ['fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn1', 'mateIn2', 'endgame', 'opening', 'middlegame', 'sacrifice'],
        defaultValue: 'fork',
      },
      {
        key: 'difficulty', label: 'Difficulty', type: 'select',
        options: ['easiest', 'easier', 'normal', 'harder', 'hardest'],
        defaultValue: 'normal',
      },
    ],
    outputs: [
      { key: 'puzzleFen',      type: 'string',   example: '"r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"', description: 'FEN at puzzle start ply' },
      { key: 'puzzleId',       type: 'string',   example: '"aAbBc"',                                  description: 'Lichess puzzle identifier' },
      { key: 'puzzleRating',   type: 'number',   example: '1320',                                     description: 'Puzzle difficulty rating' },
      { key: 'puzzleThemes',   type: 'string[]', example: '["fork", "middlegame"]',                   description: 'Tactical theme tags' },
      { key: 'puzzleSolution', type: 'string[]', example: '["d1h5", "g8f6", "h5f7"]',                 description: 'Solution moves in UCI' },
    ],
    defaultArgs: { theme: 'fork', difficulty: 'normal' },
  },
  {
    name: 'lichess_cloud_eval',
    label: 'Lichess · Position Evaluation',
    description: 'Stockfish evaluation via Lichess cloud. Pass any FEN — use {{puzzleFen}} to evaluate the active puzzle.',
    inputs: [
      {
        key: 'fen', label: 'FEN', type: 'text',
        placeholder: '{{puzzleFen}}',
        defaultValue: '{{puzzleFen}}',
      },
    ],
    outputs: [
      { key: 'evalScore',    type: 'string', example: '"+1.20" | "M3"', description: 'Centipawn score or mate-in-N' },
      { key: 'evalDepth',    type: 'number', example: '22',             description: 'Search depth reached' },
      { key: 'evalBestMove', type: 'string', example: '"e2e4"',         description: 'Best move in UCI notation' },
    ],
    defaultArgs: { fen: '{{puzzleFen}}' },
  },
]

export function ToolCallNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const raw = data as { toolName?: string; toolArgs?: string | Record<string, unknown> }

  // Normalise toolArgs to a parsed object for field-level editing
  const parsedArgs: Record<string, string> = (() => {
    if (!raw.toolArgs) return {}
    if (typeof raw.toolArgs === 'object') return raw.toolArgs as Record<string, string>
    try { return JSON.parse(raw.toolArgs) as Record<string, string> } catch { return {} }
  })()

  const tool = TOOL_CATALOGUE.find((t) => t.name === raw.toolName)

  const setArg = (key: string, value: string) => {
    const next = { ...parsedArgs, [key]: value }
    updateNodeData(id, { toolArgs: JSON.stringify(next) })
  }

  const selectTool = (name: string) => {
    const def = TOOL_CATALOGUE.find((t) => t.name === name)
    updateNodeData(id, { toolName: name, toolArgs: JSON.stringify(def?.defaultArgs ?? {}) })
  }

  return (
    <NodeWrapper type="tool_call" error={!raw.toolName}>

      {/* Tool selector */}
      <FieldLabel>API / Tool</FieldLabel>
      <select
        className="nodrag"
        style={{ ...inputStyle, cursor: 'pointer' }}
        value={raw.toolName ?? ''}
        onChange={(e) => selectTool(e.target.value)}
      >
        <option value="">— select a tool —</option>
        {TOOL_CATALOGUE.map((t) => (
          <option key={t.name} value={t.name}>{t.label}</option>
        ))}
      </select>

      {tool && (
        <>
          <FieldHint>{tool.description}</FieldHint>

          {/* Inputs */}
          {tool.inputs.length > 0 && (
            <>
              <FieldLabel>Inputs</FieldLabel>
              {tool.inputs.map((input) =>
                input.type === 'select' ? (
                  <div key={input.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 10, color: '#6b7280', minWidth: 60 }}>{input.label}</span>
                    <select
                      className="nodrag"
                      style={{ ...inputStyle, flex: 1, cursor: 'pointer' }}
                      value={parsedArgs[input.key] ?? input.defaultValue ?? ''}
                      onChange={(e) => setArg(input.key, e.target.value)}
                    >
                      {input.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                ) : (
                  <div key={input.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 10, color: '#6b7280', minWidth: 60 }}>{input.label}</span>
                    <input
                      className="nodrag"
                      style={{ ...inputStyle, flex: 1, fontFamily: 'monospace' }}
                      placeholder={input.placeholder}
                      value={parsedArgs[input.key] ?? input.defaultValue ?? ''}
                      onChange={(e) => setArg(input.key, e.target.value)}
                    />
                  </div>
                )
              )}
            </>
          )}

          {/* Outputs */}
          <FieldLabel>Outputs → state variables</FieldLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {tool.outputs.map((out) => (
              <div key={out.key} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                  <code style={{ fontSize: 10, background: '#f3f4f6', borderRadius: 2, padding: '1px 4px', fontFamily: 'monospace', color: '#374151', flexShrink: 0 }}>
                    {out.key}
                  </code>
                  <span style={{ fontSize: 9, color: '#a78bfa', fontFamily: 'monospace', flexShrink: 0 }}>{out.type}</span>
                  <span style={{ fontSize: 10, color: '#9ca3af' }}>{out.description}</span>
                </div>
                <div style={{ fontSize: 9, color: '#d1d5db', fontFamily: 'monospace', paddingLeft: 4 }}>
                  e.g. {out.example}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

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
  const d = data as { passCondition?: string; rubric?: string; maxAttempts?: number; conceptTag?: string }
  const color = '#ec4899'
  const error = !d.rubric?.trim()

  return (
    <div style={{
      background: 'white',
      border: `2px solid ${error ? '#ef4444' : color}`,
      borderRadius: 8,
      minWidth: 260,
      maxWidth: 320,
      boxShadow: error ? '0 2px 10px rgba(239,68,68,0.25)' : '0 2px 10px rgba(236,72,153,0.2)',
      fontFamily: 'system-ui, sans-serif',
      fontSize: 12,
      position: 'relative',
    }}>
      {/* Target handle top */}
      <Handle type="target" position={Position.Top} style={{ background: color, width: 14, height: 14, top: -7, border: '2px solid white' }} />

      {/* Pass handle right */}
      <Handle id="pass" type="source" position={Position.Right} style={{ background: '#22c55e', width: 14, height: 14, right: -7, border: '2px solid white', top: '50%' }} />

      {/* Fail handle left */}
      <Handle id="fail" type="source" position={Position.Left} style={{ background: '#ef4444', width: 14, height: 14, left: -7, border: '2px solid white', top: '50%' }} />

      {/* PASS badge — outside the node to the right of the handle */}
      <div style={{
        position: 'absolute', top: '50%', right: -66,
        transform: 'translateY(-50%)',
        background: '#22c55e', color: 'white',
        fontSize: 9, fontWeight: 700, letterSpacing: '0.07em',
        padding: '3px 7px', borderRadius: 4,
        pointerEvents: 'none', whiteSpace: 'nowrap',
        boxShadow: '0 1px 4px rgba(34,197,94,0.35)',
      }}>PASS →</div>

      {/* FAIL badge — outside the node to the left of the handle */}
      <div style={{
        position: 'absolute', top: '50%', left: -60,
        transform: 'translateY(-50%)',
        background: '#ef4444', color: 'white',
        fontSize: 9, fontWeight: 700, letterSpacing: '0.07em',
        padding: '3px 7px', borderRadius: 4,
        pointerEvents: 'none', whiteSpace: 'nowrap',
        boxShadow: '0 1px 4px rgba(239,68,68,0.35)',
      }}>← FAIL</div>

      {/* Header */}
      <div style={{ background: color, color: 'white', padding: '4px 10px', borderRadius: '6px 6px 0 0', fontWeight: 700, fontSize: 10, letterSpacing: '0.05em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span>◆</span>
        <span>Gate</span>
        {error && <span style={{ marginLeft: 'auto', fontSize: 12 }} title="Rubric required">⚠</span>}
      </div>

      {/* Body */}
      <div style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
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
        <FieldLabel>Concept tag <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span></FieldLabel>
        <FieldHint>Mark this concept as demonstrated when the gate passes — no separate Concept node needed.</FieldHint>
        <input className="nodrag" style={inputStyle} placeholder="e.g. fork tactics" value={d.conceptTag ?? ''} onChange={(e) => updateNodeData(id, { conceptTag: e.target.value })} />
        <FieldLabel>Max attempts</FieldLabel>
        <input className="nodrag" type="number" style={{ ...inputStyle, width: 80 }} value={d.maxAttempts ?? 3} min={1} onChange={(e) => updateNodeData(id, { maxAttempts: Number(e.target.value) })} />
      </div>
    </div>
  )
}

export function XPNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { concept?: string }
  return (
    <NodeWrapper type="xp" error={!d.concept?.trim()}>
      <FieldLabel>Concept demonstrated</FieldLabel>
      <FieldHint>What the student proved they understand. Shown as a concept chip in the encounter.</FieldHint>
      <input className="nodrag" style={inputStyle} placeholder="e.g. fork tactics, Sicilian Defense structure" value={d.concept ?? ''} onChange={(e) => updateNodeData(id, { concept: e.target.value })} />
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
  const previewFen = d.fen?.trim() || START_FEN
  return (
    <NodeWrapper type="chess_game">
      <div className="nodrag nowheel" style={{ pointerEvents: 'none', width: 220, margin: '0 auto' }}>
        <Chessboard position={previewFen} boardWidth={220} arePiecesDraggable={false} />
      </div>
      <FieldLabel>Starting FEN</FieldLabel>
      <FieldHint>Leave blank for standard starting position.</FieldHint>
      <input className="nodrag" style={inputStyle} placeholder={START_FEN} value={d.fen ?? ''} onChange={(e) => updateNodeData(id, { fen: e.target.value })} />
      <FieldLabel>Caption</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. Analyse the position" value={d.caption ?? ''} onChange={(e) => updateNodeData(id, { caption: e.target.value })} />
      <FieldLabel>Player color</FieldLabel>
      <select className="nodrag" style={inputStyle} value={d.playerColor ?? 'w'} onChange={(e) => updateNodeData(id, { playerColor: e.target.value as 'w' | 'b' })}>
        <option value="w">White</option>
        <option value="b">Black</option>
      </select>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input className="nodrag" type="checkbox" checked={d.analyzeOnMove ?? false} onChange={(e) => updateNodeData(id, { analyzeOnMove: e.target.checked })} />
        <FieldLabel>Analyse on move</FieldLabel>
      </div>
      <FieldHint>Send position to AI after each student move.</FieldHint>
    </NodeWrapper>
  )
}

export function LocationNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { name?: string; year?: string; atmosphere?: string }
  return (
    <NodeWrapper type="location" error={!d.name?.trim()}>
      <FieldLabel>Location name</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. Reykjavík, Iceland" value={d.name ?? ''} onChange={(e) => updateNodeData(id, { name: e.target.value })} />
      <FieldLabel>Year / time period</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. 1972" value={d.year ?? ''} onChange={(e) => updateNodeData(id, { year: e.target.value })} />
      <FieldLabel>Atmosphere</FieldLabel>
      <FieldHint>2-3 sensory details. These ground every scene in this location.</FieldHint>
      <textarea className="nodrag nowheel" style={{ ...textareaStyle, minHeight: 54 }} placeholder="The hall smells of cigarettes and tension. A clock ticks above board 1." value={d.atmosphere ?? ''} onChange={(e) => updateNodeData(id, { atmosphere: e.target.value })} />
    </NodeWrapper>
  )
}

export function CharacterNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { name?: string; role?: string; voice?: string; agenda?: string; mood?: string }
  return (
    <NodeWrapper type="character" error={!d.name?.trim()}>
      <FieldLabel>Name</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. Bobby Fischer" value={d.name ?? ''} onChange={(e) => updateNodeData(id, { name: e.target.value })} />
      <FieldLabel>Role</FieldLabel>
      <select className="nodrag" style={{ ...inputStyle, cursor: 'pointer' }} value={d.role ?? 'mentor'} onChange={(e) => updateNodeData(id, { role: e.target.value })}>
        <option value="mentor">Mentor</option>
        <option value="antagonist">Antagonist</option>
        <option value="peer">Peer</option>
        <option value="witness">Witness</option>
      </select>
      <FieldLabel>Voice / personality</FieldLabel>
      <FieldHint>How they speak and think. Non-negotiable for Claude.</FieldHint>
      <textarea className="nodrag nowheel" style={{ ...textareaStyle, minHeight: 54 }} placeholder="Blunt, arrogant, obsessive. Short declarative sentences. Never explains himself." value={d.voice ?? ''} onChange={(e) => updateNodeData(id, { voice: e.target.value })} />
      <FieldLabel>Agenda <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="What they want from this interaction" value={d.agenda ?? ''} onChange={(e) => updateNodeData(id, { agenda: e.target.value })} />
      <FieldLabel>Current mood</FieldLabel>
      <select className="nodrag" style={{ ...inputStyle, cursor: 'pointer' }} value={d.mood ?? 'neutral'} onChange={(e) => updateNodeData(id, { mood: e.target.value })}>
        <option value="neutral">Neutral</option>
        <option value="impatient">Impatient</option>
        <option value="impressed">Impressed</option>
        <option value="curious">Curious</option>
        <option value="skeptical">Skeptical</option>
      </select>
    </NodeWrapper>
  )
}

export function NPCDialogueNode({ id, data }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as { character?: string; style?: string; prompt?: string }
  return (
    <NodeWrapper type="npc_dialogue" error={!d.character?.trim() || !d.prompt?.trim()}>
      <FieldLabel>Character</FieldLabel>
      <input className="nodrag" style={inputStyle} placeholder="e.g. Bobby Fischer" value={d.character ?? ''} onChange={(e) => updateNodeData(id, { character: e.target.value })} />
      <FieldLabel>Style</FieldLabel>
      <select className="nodrag" style={{ ...inputStyle, cursor: 'pointer' }} value={d.style ?? 'socratic'} onChange={(e) => updateNodeData(id, { style: e.target.value })}>
        <option value="socratic">Socratic — asks leading questions</option>
        <option value="demonstration">Demonstration — shows, doesn't tell</option>
        <option value="challenge">Challenge — directly confronts</option>
        <option value="story">Story — shares a relevant anecdote</option>
      </select>
      <FieldLabel>What they convey</FieldLabel>
      <FieldHint>The concept or insight the character embeds in dialogue. Not a script — Claude writes the actual words.</FieldHint>
      <textarea className="nodrag nowheel" style={{ ...textareaStyle, minHeight: 64 }} placeholder="Fischer reveals that the knight on d5 is the soul of the position — not through explanation, but by pointing to what it controls." value={d.prompt ?? ''} onChange={(e) => updateNodeData(id, { prompt: e.target.value })} />
    </NodeWrapper>
  )
}

export function ForkNode(_props: NodeProps) {
  return (
    <div style={{
      background: '#f59e0b',
      color: 'white',
      borderRadius: 8,
      padding: '10px 24px',
      fontWeight: 700,
      fontSize: 11,
      letterSpacing: '0.07em',
      textTransform: 'uppercase',
      boxShadow: '0 2px 10px rgba(245,158,11,0.45)',
      minWidth: 130,
      textAlign: 'center',
      position: 'relative',
    }}>
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: '#d97706', width: 12, height: 12, top: -6, border: '2px solid white' }}
      />
      <div style={{ fontSize: 16, marginBottom: 2 }}>⋈</div>
      <div>FORK</div>
      <div style={{ fontSize: 9, fontWeight: 400, opacity: 0.85, marginTop: 2, letterSpacing: '0.04em', textTransform: 'none' }}>
        all branches run
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: '#d97706', width: 12, height: 12, bottom: -6, border: '2px solid white' }}
      />
    </div>
  )
}

export function MergeNode(_props: NodeProps) {
  return (
    <div style={{
      background: '#d97706',
      color: 'white',
      borderRadius: 8,
      padding: '10px 24px',
      fontWeight: 700,
      fontSize: 11,
      letterSpacing: '0.07em',
      textTransform: 'uppercase',
      boxShadow: '0 2px 10px rgba(217,119,6,0.45)',
      minWidth: 130,
      textAlign: 'center',
      position: 'relative',
    }}>
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: '#b45309', width: 12, height: 12, top: -6, border: '2px solid white' }}
      />
      <div style={{ fontSize: 16, marginBottom: 2 }}>⋈</div>
      <div>MERGE</div>
      <div style={{ fontSize: 9, fontWeight: 400, opacity: 0.85, marginTop: 2, letterSpacing: '0.04em', textTransform: 'none' }}>
        collects branches
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: '#b45309', width: 12, height: 12, bottom: -6, border: '2px solid white' }}
      />
    </div>
  )
}

// ─── nodeTypes map ──────────────────────────────────────────────────────────────

export const nodeTypes = {
  scene:       SceneNode,
  tool_call:   ToolCallNode,
  condition:   ConditionNode,
  gate:        GateNode,
  xp:          XPNode,
  image:       ImageNode,
  chess_game:  ChessGameNode,
  start:       StartNode,
  end:         EndNode,
  location:    LocationNode,
  character:   CharacterNode,
  npc_dialogue: NPCDialogueNode,
  fork:        ForkNode,
  merge:       MergeNode,
}
