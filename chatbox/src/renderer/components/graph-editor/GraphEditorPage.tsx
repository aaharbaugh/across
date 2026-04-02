import {
  addEdge,
  reconnectEdge,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getModel } from '@shared/models'
import { createModelDependencies } from '@/adapters'
import { settingsStore } from '@/stores/settingsStore'
import { SessionSettingsSchema } from '@shared/types'
import { ConditionEdge } from './ConditionEdge'
import { type DeclaredVariable, DeclaredVarsContext } from './context'
import { NODE_COLORS, NODE_LABELS, nodeTypes } from './NodeTypes'
import { defaultNodeData, deserializeToFlow, serializeToGraph } from './serializer'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface GraphSummary {
  id: string
  name: string
  characterId: string
  updatedAt: string
}

// Start is auto-placed on new graph (not draggable). Condition removed — use edge conditions instead.
const CORE_NODE_TYPES   = ['scene', 'gate', 'xp', 'end'] as const
const ADVANCED_NODE_TYPES = ['tool_call', 'image', 'chess_game'] as const
const edgeTypes = { condition: ConditionEdge }

const BUILTIN_SCOPE = [
  { name: 'xp',       type: 'number',   description: 'Total XP earned so far' },
  { name: 'attempts', type: 'number',   description: 'Gate attempt count (resets on pass)' },
  { name: 'flags',    type: 'string[]', description: 'Array of set flag strings' },
  { name: 'variables',type: 'object',   description: 'All declared graph variables' },
] as const

// ─── Toolbar item ──────────────────────────────────────────────────────────────

function NodeToolbarItem({ type, addNode }: { type: string; addNode: (t: string, pos?: { x: number; y: number }) => void }) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/reactflow-node', type)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => addNode(type)}
      style={{
        background: NODE_COLORS[type],
        color: 'white',
        border: 'none',
        borderRadius: 5,
        padding: '6px 8px',
        fontSize: 11,
        fontWeight: 600,
        cursor: 'grab',
        userSelect: 'none',
      }}
    >
      {NODE_LABELS[type]}
    </div>
  )
}

// ─── Inner editor ─────────────────────────────────────────────────────────────

function GraphEditorInner() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([
    { id: crypto.randomUUID(), type: 'start', position: { x: 200, y: 80 }, data: {} },
  ])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [graphId, setGraphId]     = useState<string | undefined>(undefined)
  const [graphName, setGraphName] = useState('Untitled Graph')
  const [characterId, setCharacterId] = useState('')
  const [declaredVars, setDeclaredVars] = useState<DeclaredVariable[]>([])
  const [status, setStatus]   = useState('')
  const [showList, setShowList] = useState(false)
  const [savedGraphs, setSavedGraphs] = useState<GraphSummary[]>([])
  const [showGenerator, setShowGenerator] = useState(false)
  const [showNarrative, setShowNarrative] = useState(false)
  const [narratorContext, setNarratorContext] = useState('')
  const [characters, setCharacters] = useState<Array<{ id: string; name: string; voice: string }>>([])

  const [genPrompt, setGenPrompt] = useState('')
  const [generating, setGenerating] = useState(false)
  const [genHistory, setGenHistory] = useState<Array<{ prompt: string; result: string }>>([])
  const genInputRef = useRef<HTMLTextAreaElement>(null)
  const genHistoryRef = useRef<HTMLDivElement>(null)

  const { screenToFlowPosition, toObject } = useReactFlow()
  const navigate = useNavigate()

  // ── Connect nodes ──────────────────────────────────────────────────────────

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) => addEdge({ ...params, type: 'condition', data: { condition: '' } }, eds)),
    [setEdges]
  )

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) =>
      setEdges((eds) => reconnectEdge(oldEdge, newConnection, eds)),
    [setEdges]
  )

  // ── Add node ───────────────────────────────────────────────────────────────

  const addNode = useCallback(
    (type: string, position?: { x: number; y: number }) => {
      const pos = position ?? screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      setNodes((nds) => [
        ...nds,
        { id: crypto.randomUUID(), type, position: pos, data: defaultNodeData(type) },
      ])
    },
    [screenToFlowPosition, setNodes]
  )

  // ── Drag-and-drop from toolbar ─────────────────────────────────────────────

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }, [])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    const type = e.dataTransfer.getData('application/reactflow-node')
    if (!type) return
    const position = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    addNode(type, position)
  }, [screenToFlowPosition, addNode])

  // ── New / Save / Load / Delete ─────────────────────────────────────────────

  const handleNew = useCallback(() => {
    const startId = crypto.randomUUID()
    setNodes([{ id: startId, type: 'start', position: { x: 200, y: 80 }, data: {} }])
    setEdges([])
    setGraphId(undefined); setGraphName('Untitled Graph')
    setCharacterId(''); setDeclaredVars([])
    setNarratorContext(''); setCharacters([])
    setStatus('New graph created')
  }, [setNodes, setEdges])

  const handleSave = useCallback(async () => {
    try {
      const newId = graphId ?? crypto.randomUUID()
      const graph = serializeToGraph(
        nodes, edges, newId, characterId,
        narratorContext || undefined,
        characters.filter(c => c.name.trim()).map(c => ({ name: c.name.trim(), voice: c.voice.trim() }))
      )
      const flowState = { ...toObject(), declaredVariables: declaredVars, narratorContext, characters }
      const result = await window.electronAPI.invoke('across:graphs:save', {
        id: graphId,
        name: graphName,
        characterId,
        graphJson: JSON.stringify(graph),
        flowJson: JSON.stringify(flowState),
      })
      setGraphId(result.id)
      setStatus(`Saved "${graphName}"`)
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [nodes, edges, graphId, graphName, characterId, declaredVars, narratorContext, characters, toObject])

  const handleOpenList = useCallback(async () => {
    try {
      setSavedGraphs(await window.electronAPI.invoke('across:graphs:list'))
      setShowList(true)
    } catch (err) {
      setStatus(`Error loading list: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [])

  const handleLoad = useCallback(async (id: string) => {
    try {
      const record = await window.electronAPI.invoke('across:graphs:get', id)
      if (!record) return
      const flow = JSON.parse(record.flowJson)
      // Sanitize: ensure every node has a valid position (old saves may lack it)
      const safeNodes = (flow.nodes ?? []).map((n: Node, i: number) => ({
        ...n,
        position: n.position ?? { x: 200, y: 80 + i * 160 },
      }))
      // Deduplicate IDs in case of corrupted saves
      const seenNodeIds = new Set<string>()
      const dedupedNodes = safeNodes.filter((n: Node) => {
        if (seenNodeIds.has(n.id)) return false
        seenNodeIds.add(n.id)
        return true
      })
      const seenEdgeIds = new Set<string>()
      const dedupedEdges = (flow.edges ?? []).filter((e: Edge) => {
        if (seenEdgeIds.has(e.id)) return false
        seenEdgeIds.add(e.id)
        return true
      })
      setNodes(dedupedNodes)
      setEdges(dedupedEdges)
      setDeclaredVars(flow.declaredVariables ?? [])
      setNarratorContext(flow.narratorContext ?? '')
      setCharacters((flow.characters ?? []).map((c: { name: string; voice: string }) => ({ ...c, id: crypto.randomUUID() })))
      setGraphId(record.id); setGraphName(record.name); setCharacterId(record.characterId)
      setShowList(false); setStatus(`Loaded "${record.name}"`)
    } catch (err) {
      setStatus(`Error loading: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [setNodes, setEdges])

  const handleDelete = useCallback(async (id: string) => {
    try {
      await window.electronAPI.invoke('across:graphs:delete', id)
      setSavedGraphs((gs) => gs.filter((g) => g.id !== id))
      if (graphId === id) handleNew()
    } catch (err) {
      setStatus(`Error deleting: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [graphId, handleNew])

  useEffect(() => {
    if (!status) return
    const t = setTimeout(() => setStatus(''), 3000)
    return () => clearTimeout(t)
  }, [status])

  // Auto-load most recently edited graph on mount
  useEffect(() => {
    window.electronAPI.invoke('across:graphs:list').then((graphs: GraphSummary[]) => {
      if (graphs.length > 0) handleLoad(graphs[0].id)
    }).catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Declared variables helpers ─────────────────────────────────────────────

  const addVar = () =>
    setDeclaredVars((v) => [...v, { id: crypto.randomUUID(), name: '', type: 'boolean', description: '' }])

  const updateVar = (id: string, patch: Partial<DeclaredVariable>) =>
    setDeclaredVars((v) => v.map((x) => (x.id === id ? { ...x, ...patch } : x)))

  const removeVar = (id: string) =>
    setDeclaredVars((v) => v.filter((x) => x.id !== id))

  // ── AI lesson generator ────────────────────────────────────────────────────

  const handleGenerate = useCallback(async () => {
    if (!genPrompt.trim() || generating) return
    setGenerating(true)
    setStatus('Thinking…')

    try {
      const globalSettings = settingsStore.getState().getSettings()
      const sessionSettings = SessionSettingsSchema.parse({
        ...globalSettings,
        provider: globalSettings.defaultChatModel?.provider,
        modelId: globalSettings.defaultChatModel?.model,
      })
      const dependencies = await createModelDependencies()
      const model = getModel(sessionSettings, globalSettings, { uuid: '' }, dependencies)
      if (!model) throw new Error('No AI model configured. Add an API key in Settings.')

      // Snapshot current graph so Claude can see what already exists
      const currentFlow = toObject()
      const existingNodes = currentFlow.nodes.map((n) => ({
        id: n.id, type: n.type, position: n.position, data: n.data,
      }))
      const existingEdges = currentFlow.edges.map((e) => ({
        id: e.id, source: e.source, target: e.target, data: e.data,
      }))
      const hasExistingContent = existingNodes.some((n) => n.type !== 'start')

      const systemPrompt = `You are a lesson graph designer for an immersive educational RPG platform.
The student experiences lessons as a narrative — a time-travel adventure with real historical figures.
Return ONLY a valid JSON object. No markdown fences. No extra text.

━━━ NODE TYPES ━━━

scene   — { "prompt": "Rich narrative prompt for the RPG narrator AI. Write as a director's brief: the historical setting, the character the student encounters, and the challenge that emerges naturally from the story. Include tension, atmosphere, and the specific question or task. 3-5 sentences minimum." }

gate    — { "rubric": "Plain-English description of what the student must demonstrate to pass. E.g: Student should name the tactical motif, explain why it wins material, and show they understand why the alternative moves fail.", "passCondition": "variables.eval_accuracy > 0.7", "maxAttempts": 3 }
          Available eval variables: eval_confidence (0-1), eval_accuracy (0-1), eval_creativity (0-1), eval_reasoning (bool)

xp      — { "amount": 100, "concept": "The specific concept the student just mastered, e.g. 'the knight fork tactic'" }

tool_call — { "toolName": "lichess_daily_puzzle", "toolArgs": {} }
            Other tools: lichess_puzzle_by_theme, lichess_cloud_eval

start / end / image — no data fields required

━━━ EDGE FORMAT ━━━

Every edge must follow this exact format:
{ "id": "e_unique_id", "source": "sourceNodeId", "target": "targetNodeId", "data": { "condition": "" } }

For conditional routing (gate fail loops, branching):
{ "id": "e_unique_id", "source": "gateId", "target": "sceneId", "data": { "condition": "attempts < 3" } }
Leave condition empty string "" for unconditional edges.

━━━ WIRING RULES (mandatory) ━━━

1. EVERY node except 'end' must have at least one outgoing edge
2. EVERY node except 'start' must have at least one incoming edge
3. Gate nodes need TWO outgoing edges: one forward (pass), one backward to scene (fail)
   - Pass edge: condition "" (first match wins when gate passes)
   - Fail edge: condition "attempts < maxAttempts" or "" as fallback
4. Standard flow: start → [tool_call →] scene → gate → xp → end
5. Gate fail wire always loops back to the scene before that gate

━━━ COMPLETE EXAMPLE ━━━

{
  "graphName": "The Fork — Fischer 1972",
  "nodes": [
    { "id": "s1", "type": "start", "position": { "x": 200, "y": 80 }, "data": {} },
    { "id": "n1", "type": "tool_call", "position": { "x": 200, "y": 240 }, "data": { "toolName": "lichess_daily_puzzle", "toolArgs": {} } },
    { "id": "n2", "type": "scene", "position": { "x": 200, "y": 400 }, "data": { "prompt": "Reykjavík, 1972. Game 6 of the World Chess Championship. Bobby Fischer sits across from Boris Spassky, the position razor-tense after 24 moves. Fischer leans forward, his eyes locked on the board. The puzzle position is loaded — {{puzzleFen}}. He taps the table once. 'You see it or you don't,' he says. 'Show me you see it.'" } },
    { "id": "n3", "type": "gate", "position": { "x": 200, "y": 560 }, "data": { "rubric": "Student should identify the tactical motif (fork, pin, skewer, etc.) by name, explain which pieces are being attacked, and state why the move works.", "passCondition": "variables.eval_accuracy > 0.7 && variables.eval_reasoning", "maxAttempts": 3 } },
    { "id": "n4", "type": "xp", "position": { "x": 200, "y": 720 }, "data": { "amount": 150, "concept": "the knight fork tactic" } },
    { "id": "n5", "type": "end", "position": { "x": 200, "y": 880 }, "data": {} }
  ],
  "edges": [
    { "id": "e1", "source": "s1", "target": "n1", "data": { "condition": "" } },
    { "id": "e2", "source": "n1", "target": "n2", "data": { "condition": "" } },
    { "id": "e3", "source": "n2", "target": "n3", "data": { "condition": "" } },
    { "id": "e4", "source": "n3", "target": "n4", "data": { "condition": "" } },
    { "id": "e5", "source": "n3", "target": "n2", "data": { "condition": "attempts < 3" } },
    { "id": "e6", "source": "n4", "target": "n5", "data": { "condition": "" } }
  ]
}

━━━ RETURN FORMAT ━━━

{
  "graphName": "Name of the lesson",
  "characterId": "optional",
  "nodes": [ /* ALL nodes — existing + new. Omitted nodes are deleted. */ ],
  "edges": [ /* ALL edges — existing + new. Omitted edges are deleted. WIRING IS MANDATORY. */ ]
}

Rules:
- Include ALL existing nodes/edges you want to keep — omission = deletion
- Position nodes at x:200, incrementing y by 160 per node
- Use unique IDs prefixed with "n_" for nodes, "e_" for edges
- Scene prompts must be narrative and specific — name the place, year, character, and challenge
- Gate rubrics must be plain English describing demonstrated understanding
- Every gate must have a fail loop back to its scene
- Generate at least 2-3 scene→gate→xp cycles before the end node — single-scene graphs are too short
- The experience should feel like a continuous world, not a lesson with a start and finish`

      // Build conversation: history + current prompt
      const historyMessages = genHistory.flatMap((h) => [
        { role: 'user' as const, content: h.prompt },
        { role: 'assistant' as const, content: h.result },
      ])

      const userMessage = [
        hasExistingContent
          ? `Current graph:\n${JSON.stringify({ nodes: existingNodes, edges: existingEdges }, null, 2)}`
          : 'Current graph: empty (only a start node)',
        ``,
        `Request: ${genPrompt.trim()}`,
      ].join('\n')

      const messages = [
        ...(model.isSupportSystemMessage?.() !== false
          ? [{ role: 'system' as const, content: systemPrompt }]
          : [{ role: 'user' as const, content: systemPrompt + '\n\n---\n\n' }]),
        ...historyMessages,
        { role: 'user' as const, content: userMessage },
      ]

      const result = await model.chat(messages, {})
      const raw = result.contentParts
        .filter((p) => p.type === 'text')
        .map((p) => ('text' in p ? p.text : ''))
        .join('')
        .trim()

      const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
      const parsed = JSON.parse(stripped) as {
        graphName?: string
        characterId?: string
        nodes: Array<{ id: string; type: string; position: { x: number; y: number }; data: Record<string, unknown> }>
        edges: Array<{ id: string; source: string; target: string; data?: Record<string, unknown> }>
      }

      const { nodes: newNodes, edges: newEdges } = deserializeToFlow(parsed.nodes, parsed.edges ?? [])

      // Deduplicate IDs — AI sometimes reuses existing node IDs
      const seenN = new Set<string>()
      const seenE = new Set<string>()
      setNodes(newNodes.filter((n) => { if (seenN.has(n.id)) return false; seenN.add(n.id); return true }))
      setEdges(newEdges.filter((e) => { if (seenE.has(e.id)) return false; seenE.add(e.id); return true }))
      if (parsed.graphName) setGraphName(parsed.graphName)
      if (parsed.characterId) setCharacterId(parsed.characterId)

      // Add to history so the next prompt has full context
      const historyEntry = { prompt: genPrompt.trim(), result: stripped }
      setGenHistory((h) => [...h, historyEntry])
      setGenPrompt('')

      const newNodeCount = parsed.nodes.length - existingNodes.length
      setStatus(newNodeCount > 0 ? `Added ${newNodeCount} node(s) — keep going or save` : 'Graph updated — keep going or save')

      // Scroll history to bottom
      setTimeout(() => {
        if (genHistoryRef.current) genHistoryRef.current.scrollTop = genHistoryRef.current.scrollHeight
      }, 50)
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setGenerating(false)
    }
  }, [genPrompt, generating, setNodes, setEdges, toObject, genHistory])

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <DeclaredVarsContext.Provider value={declaredVars}>
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#f8fafc' }}>

        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', background: 'white', borderBottom: (showGenerator || showNarrative) ? 'none' : '1px solid #e5e7eb', flexShrink: 0 }}>
          <TopBtn onClick={() => navigate({ to: '/' })} color="#6b7280">← Back</TopBtn>
          <input value={graphName} onChange={(e) => setGraphName(e.target.value)} style={{ ...topInputStyle, fontWeight: 600, fontSize: 14, width: 200 }} placeholder="Graph name" />
          <input value={characterId} onChange={(e) => setCharacterId(e.target.value)} style={{ ...topInputStyle, width: 140 }} placeholder="Character ID" />
          <div style={{ flex: 1 }} />
          {status && <span style={{ fontSize: 12, color: status.startsWith('Error') ? '#ef4444' : '#22c55e' }}>{status}</span>}
          <TopBtn onClick={() => setShowNarrative((v) => !v)} color="#0891b2">
            🎭 Narrative
          </TopBtn>
          <TopBtn
            onClick={() => {
              setShowGenerator((v) => !v)
              setTimeout(() => genInputRef.current?.focus(), 50)
            }}
            color="#8b5cf6"
          >
            ✨ Generate
          </TopBtn>
          <TopBtn onClick={handleNew} color="#6b7280">New</TopBtn>
          <TopBtn onClick={handleSave} color="#3b82f6">Save</TopBtn>
          <TopBtn onClick={handleOpenList} color="#8b5cf6">Graphs</TopBtn>
          {graphId && (
            <TopBtn
              onClick={() => navigate({ to: '/encounter', search: { graphId } })}
              color="#22c55e"
            >
              ▶ Play
            </TopBtn>
          )}
        </div>

        {/* Narrative settings panel */}
        {showNarrative && (
          <div style={{
            display: 'flex', gap: 16, padding: '12px 16px',
            background: '#ecfeff', borderBottom: '1px solid #e5e7eb', flexShrink: 0,
          }}>
            {/* World / setting context */}
            <div style={{ flex: 1 }}>
              <div style={{ ...sectionLabel, color: '#0891b2', marginBottom: 6 }}>World & Setting</div>
              <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>
                Describe the world the student enters. Claude uses this instead of the default "time traveler through chess history" context.
              </div>
              <textarea
                value={narratorContext}
                onChange={(e) => setNarratorContext(e.target.value)}
                placeholder={`e.g. "The year is 1972. The student is a young journalist embedded in Reykjavík during the Cold War chess match that captivated the world. Every position on the board mirrors a political crisis. Getting a chess concept wrong could mean losing your press credentials — or worse."`}
                rows={4}
                style={{
                  width: '100%', boxSizing: 'border-box', resize: 'vertical',
                  border: '1px solid #a5f3fc', borderRadius: 6, padding: '8px 10px',
                  fontSize: 12, fontFamily: 'system-ui, sans-serif', outline: 'none',
                  background: 'white', lineHeight: 1.5, color: '#0e7490',
                }}
              />
            </div>
            {/* Character voices */}
            <div style={{ width: 320, flexShrink: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ ...sectionLabel, color: '#0891b2' }}>Character Voices</div>
                <button
                  onClick={() => setCharacters((c) => [...c, { id: crypto.randomUUID(), name: '', voice: '' }])}
                  style={{ background: '#0891b2', color: 'white', border: 'none', borderRadius: 4, padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}
                >+ Add</button>
              </div>
              <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>
                How each character speaks. Claude uses these instead of the hardcoded Fischer/Spassky voices.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                {characters.length === 0 && (
                  <div style={{ fontSize: 11, color: '#a5f3fc', fontStyle: 'italic' }}>
                    No custom voices — defaults (Fischer, Spassky) will be used.
                  </div>
                )}
                {characters.map((c) => (
                  <div key={c.id} style={{ background: 'white', border: '1px solid #a5f3fc', borderRadius: 6, padding: '6px 8px', position: 'relative' }}>
                    <button
                      onClick={() => setCharacters((ch) => ch.filter((x) => x.id !== c.id))}
                      style={{ position: 'absolute', top: 4, right: 4, background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 12 }}
                    >×</button>
                    <input
                      value={c.name}
                      onChange={(e) => setCharacters((ch) => ch.map((x) => x.id === c.id ? { ...x, name: e.target.value } : x))}
                      placeholder="Character name"
                      style={{ ...varInputStyle, fontWeight: 600, marginBottom: 4, color: '#0e7490' }}
                    />
                    <input
                      value={c.voice}
                      onChange={(e) => setCharacters((ch) => ch.map((x) => x.id === c.id ? { ...x, voice: e.target.value } : x))}
                      placeholder="Voice description, e.g. sardonic, measured, old-world dignity"
                      style={{ ...varInputStyle, color: '#6b7280' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* AI generator panel */}
        {showGenerator && (
          <div style={{
            display: 'flex', flexDirection: 'column', gap: 0,
            background: '#faf5ff', borderBottom: '1px solid #e5e7eb',
            flexShrink: 0, maxHeight: 280,
          }}>
            {/* History */}
            {genHistory.length > 0 && (
              <div
                ref={genHistoryRef}
                style={{ overflowY: 'auto', padding: '8px 12px', borderBottom: '1px solid #e9d5ff', maxHeight: 160 }}
              >
                {genHistory.map((h, i) => (
                  <div key={i} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 11, color: '#7c3aed', fontWeight: 600, marginBottom: 2 }}>
                      → {h.prompt}
                    </div>
                    <div style={{ fontSize: 10, color: '#9ca3af', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {h.result.slice(0, 120)}…
                    </div>
                  </div>
                ))}
              </div>
            )}
            {/* Input row */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px' }}>
              <textarea
                ref={genInputRef}
                value={genPrompt}
                onChange={(e) => setGenPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleGenerate() }}
                placeholder={genHistory.length === 0
                  ? 'Describe the lesson… e.g. "Bobby Fischer teaches a beginner the fork tactic."'
                  : 'Keep going… e.g. "Now add a second scene with a harder puzzle."'}
                style={{
                  flex: 1, resize: 'none', border: '1px solid #d8b4fe', borderRadius: 6,
                  padding: '8px 10px', fontSize: 13, fontFamily: 'system-ui, sans-serif',
                  outline: 'none', minHeight: 48, background: 'white', lineHeight: 1.5,
                }}
                rows={2}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <TopBtn onClick={handleGenerate} color="#8b5cf6" disabled={generating || !genPrompt.trim()}>
                  {generating ? '…' : '⌘↵ Add'}
                </TopBtn>
                {genHistory.length > 0 && (
                  <TopBtn onClick={() => { setGenHistory([]); setGenPrompt('') }} color="#6b7280">
                    Clear
                  </TopBtn>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Editor area */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

          {/* Left: node toolbar */}
          <div style={{ width: 110, background: 'white', borderRight: '1px solid #e5e7eb', padding: 8, display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', flexShrink: 0 }}>
            <div style={sectionLabel}>Nodes</div>
            {CORE_NODE_TYPES.map((type) => (
              <NodeToolbarItem key={type} type={type} addNode={addNode} />
            ))}
            <div style={{ ...sectionLabel, marginTop: 8 }}>Advanced</div>
            {ADVANCED_NODE_TYPES.map((type) => (
              <NodeToolbarItem key={type} type={type} addNode={addNode} />
            ))}
          </div>

          {/* Center: canvas */}
          <div style={{ flex: 1 }}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onReconnect={onReconnect}
              onDrop={onDrop}
              onDragOver={onDragOver}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              deleteKeyCode="Delete"
              multiSelectionKeyCode="Shift"
              reconnectRadius={20}
            >
              <Background color="#e5e7eb" gap={20} />
              <Controls />
              <MiniMap nodeColor={(n) => NODE_COLORS[n.type ?? ''] ?? '#6b7280'} style={{ background: 'white', border: '1px solid #e5e7eb' }} />
            </ReactFlow>
          </div>

          {/* Right: scope + variables panel */}
          <div style={{ width: 230, background: 'white', borderLeft: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', overflowY: 'auto', flexShrink: 0 }}>

            {/* Built-in scope */}
            <div style={{ padding: '10px 12px', borderBottom: '1px solid #f3f4f6' }}>
              <div style={sectionLabel}>Built-in scope</div>
              <div style={{ fontSize: 10, color: '#9ca3af', marginBottom: 6 }}>Always available in conditions</div>
              {BUILTIN_SCOPE.map((v) => (
                <div key={v.name} style={{ marginBottom: 5 }}>
                  <code style={codeTag}>{v.name}</code>
                  <span style={typeTag}>{v.type}</span>
                  <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 1 }}>{v.description}</div>
                </div>
              ))}
              <div style={{ marginTop: 8, padding: '6px 8px', background: '#f9fafb', borderRadius: 5, fontSize: 10, color: '#6b7280', fontFamily: 'monospace', lineHeight: 1.6 }}>
                <div style={{ color: '#9ca3af', fontFamily: 'system-ui', marginBottom: 3, fontWeight: 600 }}>Examples</div>
                <div>xp &gt;= 100</div>
                <div>variables.explained === true</div>
                <div>flags.includes('seen_hint')</div>
                <div>attempts &lt; 3</div>
              </div>
            </div>

            {/* Declared variables */}
            <div style={{ padding: '10px 12px', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={sectionLabel}>Graph variables</div>
                <button onClick={addVar} style={{ background: '#3b82f6', color: 'white', border: 'none', borderRadius: 4, padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}>+ Add</button>
              </div>
              <div style={{ fontSize: 10, color: '#9ca3af', marginBottom: 8 }}>Variables set by tools or resume(). Reference as <code>variables.name</code></div>
              {declaredVars.length === 0 && (
                <div style={{ fontSize: 11, color: '#d1d5db', fontStyle: 'italic' }}>No variables declared yet.</div>
              )}
              {declaredVars.map((v) => (
                <div key={v.id} style={{ marginBottom: 10, padding: '6px 8px', background: '#f9fafb', borderRadius: 5, position: 'relative' }}>
                  <button onClick={() => removeVar(v.id)} style={{ position: 'absolute', top: 4, right: 4, background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 12 }}>×</button>
                  <input
                    value={v.name}
                    onChange={(e) => updateVar(v.id, { name: e.target.value })}
                    placeholder="name"
                    style={{ ...varInputStyle, fontFamily: 'monospace', fontWeight: 600, marginBottom: 3 }}
                  />
                  <select value={v.type} onChange={(e) => updateVar(v.id, { type: e.target.value as DeclaredVariable['type'] })} style={{ ...varInputStyle, marginBottom: 3 }}>
                    <option value="boolean">boolean</option>
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="string[]">string[]</option>
                  </select>
                  <input
                    value={v.description}
                    onChange={(e) => updateVar(v.id, { description: e.target.value })}
                    placeholder="description…"
                    style={{ ...varInputStyle, color: '#6b7280' }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Graph list modal */}
        {showList && (
          <div style={overlayStyle} onClick={() => setShowList(false)}>
            <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <strong style={{ fontSize: 15 }}>Saved Graphs</strong>
                <button onClick={() => setShowList(false)} style={closeBtnStyle}>✕</button>
              </div>
              {savedGraphs.length === 0 ? (
                <div style={{ color: '#9ca3af', fontSize: 13 }}>No saved graphs yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {savedGraphs.map((g) => (
                    <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: '#f9fafb', borderRadius: 6 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{g.name}</div>
                        <div style={{ fontSize: 11, color: '#6b7280' }}>
                          {g.characterId || 'No character'} · {new Date(g.updatedAt + ' UTC').toLocaleString()}
                        </div>
                      </div>
                      <TopBtn onClick={() => handleLoad(g.id)} color="#3b82f6">Load</TopBtn>
                      <TopBtn onClick={() => handleDelete(g.id)} color="#ef4444">Delete</TopBtn>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DeclaredVarsContext.Provider>
  )
}

// ─── Public export ─────────────────────────────────────────────────────────────

export function GraphEditorPage() {
  return (
    <ReactFlowProvider>
      <GraphEditorInner />
    </ReactFlowProvider>
  )
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const topInputStyle: React.CSSProperties = {
  border: '1px solid #e5e7eb', borderRadius: 5, padding: '4px 8px', fontSize: 12, outline: 'none',
}

const varInputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', border: '1px solid #e5e7eb', borderRadius: 4,
  padding: '2px 5px', fontSize: 11, outline: 'none', background: 'white',
}

const sectionLabel: React.CSSProperties = {
  fontSize: 10, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '0.05em', marginBottom: 4,
}

const codeTag: React.CSSProperties = {
  background: '#f3f4f6', borderRadius: 3, padding: '0 4px', fontSize: 11,
  fontFamily: 'monospace', color: '#1f2937', marginRight: 4,
}

const typeTag: React.CSSProperties = {
  fontSize: 10, color: '#8b5cf6', fontFamily: 'monospace',
}

function TopBtn({ onClick, color, children, disabled }: { onClick: () => void; color: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        background: disabled ? '#d1d5db' : color, color: 'white', border: 'none',
        borderRadius: 5, padding: '5px 12px', fontSize: 12, fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.7 : 1,
      }}
    >
      {children}
    </button>
  )
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
}

const modalStyle: React.CSSProperties = {
  background: 'white', borderRadius: 10, padding: 20, width: 480,
  maxHeight: '70vh', overflowY: 'auto', boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
}

const closeBtnStyle: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#6b7280',
}
