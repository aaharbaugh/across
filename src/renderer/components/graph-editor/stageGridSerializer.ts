import type { EncounterTheme, Graph, GraphNode, Wire } from '@shared/across/types'
import type { GridNode } from './StageGridEditor'

// ─── Serialize grid → Graph ─────────────────────────────────────────────────────

export function serializeGridToGraph(
  nodes: GridNode[],
  rowCount: number,
  colCount: number,
  graphId: string,
  characterId: string,
  narratorContext?: string,
  theme?: EncounterTheme,
): Graph {
  // ── Semantic execution order within a turn row ────────────────────────────
  // Everything in a row is the same moment in time. The chain runs in this
  // order so each type has what it needs when it executes:
  //   1. character   — injects name/voice/mood into state variables
  //   2. tool_call   — fetches external data (puzzle FEN etc.) before the scene
  //   3. scene       — main narrative; blocks waiting for the student
  //   4. image       — auto-advancing visual displayed alongside the scene
  //   5. npc_dialogue— character speaks (after scene sets context)
  //   6. chess_game  — interactive board (reward / activity)
  //   7. gate        — evaluates the student's answer; routes to next turn
  const TURN_ORDER: Record<string, number> = {
    character:    0,
    tool_call:    1,
    scene:        2,
    image:        3,
    npc_dialogue: 4,
    chess_game:   5,
    simulation:   5,
    gate:         6,
  }
  const turnOrder = (n: GridNode) => TURN_ORDER[n.type] ?? 99

  // Group nodes by row, sorted by semantic turn order (not column)
  const byRow = new Map<number, GridNode[]>()
  for (let r = 0; r < rowCount; r++) byRow.set(r, [])
  for (const n of nodes) {
    const group = byRow.get(n.row) ?? []
    group.push(n)
    byRow.set(n.row, group)
  }
  for (const group of byRow.values()) {
    group.sort((a, b) => turnOrder(a) - turnOrder(b))
  }

  // Find the first node in a given row (first in semantic execution order)
  const firstInRow = (r: number): GridNode | undefined => {
    const group = byRow.get(r) ?? []
    return group[0]
  }

  // Find first node overall (scan row 0, then row 1, etc.)
  const firstNodeOverall = (): GridNode | undefined => {
    for (let r = 0; r < rowCount; r++) {
      const first = firstInRow(r)
      if (first) return first
    }
    return undefined
  }

  // Find next node in same row (by semantic order)
  const nextInRow = (node: GridNode): GridNode | undefined => {
    const group = byRow.get(node.row) ?? []
    const idx = group.findIndex((n) => n.id === node.id)
    if (idx === -1) return undefined
    return group[idx + 1]
  }

  // Find first node in next populated row after a given row
  const firstInNextRow = (fromRow: number): GridNode | undefined => {
    for (let r = fromRow + 1; r < rowCount; r++) {
      const first = firstInRow(r)
      if (first) return first
    }
    return undefined
  }

  const graphNodes: Graph['nodes'] = {}

  // ── Build wires for each node ──────────────────────────────────────────────

  const buildWires = (node: GridNode): Wire[] => {
    if (node.type === 'end') return []

    if (node.type === 'gate') {
      const wires: Wire[] = []

      // PASS wire
      const passTarget =
        node.passRow !== undefined ? firstInRow(node.passRow) : firstInNextRow(node.row)
      if (passTarget) {
        wires.push({
          id: `w-${node.id}-pass`,
          targetNodeId: passTarget.id,
          sourceHandle: 'pass',
        })
      }

      // FAIL wire — default loops back to the scene node in the same row
      const sceneInRow = (byRow.get(node.row) ?? []).find(n => n.type === 'scene')
      const failTarget =
        node.failRow !== undefined
          ? firstInRow(node.failRow)
          : sceneInRow ?? firstInRow(node.row)   // retry: back to scene, or start of row
      if (failTarget) {
        wires.push({
          id: `w-${node.id}-fail`,
          targetNodeId: failTarget.id,
          sourceHandle: 'fail',
        })
      }

      return wires
    }

    // Default: next in row, or first of next row
    const next = nextInRow(node) ?? firstInNextRow(node.row)
    if (!next) return []
    return [{ id: `w-${node.id}-next`, targetNodeId: next.id }]
  }

  // ── Build start node wires ─────────────────────────────────────────────────

  const startTarget = firstInRow(0) ?? firstNodeOverall()
  const startWires: Wire[] = startTarget
    ? [{ id: 'w-grid-start-0', targetNodeId: startTarget.id }]
    : []

  graphNodes['grid-start'] = {
    id: 'grid-start',
    type: 'start',
    wires: startWires,
  }

  // ── Serialize each GridNode ────────────────────────────────────────────────

  for (const node of nodes) {
    const d = node.data
    const wires = buildWires(node)
    const base = { id: node.id, wires }

    let graphNode: GraphNode

    switch (node.type) {
      case 'end':
        graphNode = { ...base, type: 'end' }
        break
      case 'scene':
        graphNode = {
          ...base,
          type: 'scene',
          prompt: (d.prompt as string) ?? '',
          ...(d.location   ? { location:   d.location   as string } : {}),
          ...(d.year       ? { year:       d.year       as string } : {}),
          ...(d.atmosphere ? { atmosphere: d.atmosphere as string } : {}),
        }
        break
      case 'tool_call': {
        // toolArgs may be stored as an object (new) or JSON string (legacy)
        let toolArgs: Record<string, unknown> = {}
        const raw = d.toolArgs
        if (raw && typeof raw === 'object') {
          toolArgs = raw as Record<string, unknown>
        } else if (typeof raw === 'string') {
          try { toolArgs = JSON.parse(raw) } catch { toolArgs = {} }
        }
        graphNode = {
          ...base,
          type: 'tool_call',
          toolName: (d.toolName as string) ?? '',
          toolArgs,
        }
        break
      }
      case 'gate':
        graphNode = {
          ...base,
          type: 'gate',
          passCondition: (d.passCondition as string) ?? 'false',
          rubric: (d.rubric as string) || undefined,
          maxAttempts: (d.maxAttempts as number) || undefined,
          conceptTag: (d.conceptTag as string) || undefined,
        }
        break
      case 'xp':
        graphNode = { ...base, type: 'xp', concept: (d.concept as string) ?? '' }
        break
      case 'image':
        graphNode = {
          ...base,
          type: 'image',
          prompt: (d.prompt as string) ?? '',
          ...(d.imageData ? { imageData: d.imageData as string } : {}),
        }
        break
      case 'chess_game':
        graphNode = {
          ...base,
          type: 'chess_game',
          fen: (d.fen as string) || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          caption: (d.caption as string) || undefined,
          analyzeOnMove: (d.analyzeOnMove as boolean) ?? false,
          playerColor: (d.playerColor as 'w' | 'b') ?? 'w',
        }
        break
      case 'simulation': {
        let simConfig: Record<string, unknown> = {}
        if (d.simConfig && typeof d.simConfig === 'object') {
          simConfig = d.simConfig as Record<string, unknown>
        }
        graphNode = {
          ...base,
          type: 'simulation',
          simType: (d.simType as 'projectile') ?? 'projectile',
          description: (d.description as string) ?? '',
          simConfig,
        }
        break
      }
      case 'location':
        graphNode = {
          ...base,
          type: 'location',
          name: (d.name as string) ?? '',
          year: (d.year as string) || undefined,
          atmosphere: (d.atmosphere as string) ?? '',
        }
        break
      case 'character':
        graphNode = {
          ...base,
          type: 'character',
          name: (d.name as string) ?? '',
          role: ((d.role as string) ?? 'mentor') as 'mentor' | 'antagonist' | 'peer' | 'witness',
          voice: (d.voice as string) ?? '',
          agenda: (d.agenda as string) || undefined,
          mood: (d.mood as string) || undefined,
        }
        break
      case 'npc_dialogue':
        graphNode = {
          ...base,
          type: 'npc_dialogue',
          character: (d.character as string) ?? '',
          style: ((d.style as string) ?? 'socratic') as 'socratic' | 'demonstration' | 'challenge' | 'story',
          prompt: (d.prompt as string) ?? '',
        }
        break
      default:
        // Fallback: treat as end node
        graphNode = { ...base, type: 'end' }
    }

    graphNodes[node.id] = graphNode
  }

  return {
    id: graphId,
    characterId,
    startNodeId: 'grid-start',
    nodes: graphNodes,
    ...(narratorContext?.trim() ? { narratorContext: narratorContext.trim() } : {}),
    ...(theme ? { theme } : {}),
  }
}

// ─── Deserialize Graph → grid ───────────────────────────────────────────────────

export function deserializeGraphToGrid(
  graph: Graph
): { nodes: GridNode[]; rowCount: number; colCount: number } {
  const allNodes = Object.values(graph.nodes)

  // BFS rank assignment (longest-path from start)
  const startId = graph.startNodeId

  // Build adjacency
  const out = new Map<string, string[]>()
  for (const n of allNodes) {
    out.set(n.id, n.wires.map((w) => w.targetNodeId))
  }

  // Longest-path rank via iterative BFS
  const rank = new Map<string, number>()
  rank.set(startId, 0)
  const queue: string[] = [startId]
  const visited = new Set<string>()

  while (queue.length > 0) {
    const id = queue.shift()!
    if (visited.has(id)) continue
    visited.add(id)
    const r = rank.get(id) ?? 0
    for (const tid of out.get(id) ?? []) {
      const prev = rank.get(tid) ?? -1
      if (r + 1 > prev) {
        rank.set(tid, r + 1)
        queue.push(tid)
      }
    }
  }

  // Any unreached nodes get rank 0
  for (const n of allNodes) {
    if (!rank.has(n.id)) rank.set(n.id, 0)
  }

  // Group by rank, preserve insertion order within each rank
  const byRank = new Map<number, GraphNode[]>()
  for (const n of allNodes) {
    const r = rank.get(n.id) ?? 0
    if (!byRank.has(r)) byRank.set(r, [])
    byRank.get(r)!.push(n)
  }

  // Build a lookup: nodeId → row
  const nodeRow = new Map<string, number>()
  for (const [r, group] of byRank) {
    for (const n of group) nodeRow.set(n.id, r)
  }

  // Helper: find row of target for a given sourceHandle
  const targetRow = (node: GraphNode, sourceHandle: string): number | undefined => {
    const wire = node.wires.find((w) => w.sourceHandle === sourceHandle)
    if (!wire) return undefined
    return nodeRow.get(wire.targetNodeId)
  }

  // Build GridNodes (skip start node)
  const gridNodes: GridNode[] = []

  for (const [r, group] of byRank) {
    group.forEach((n, colIndex) => {
      if (n.id === startId) return // skip implicit start

      const gridNode: GridNode = {
        id: n.id,
        type: n.type,
        data: extractData(n),
        row: r,
        col: colIndex,
        rowSpan: 1,
      }

      if (n.type === 'gate') {
        const pr = targetRow(n, 'pass')
        const fr = targetRow(n, 'fail')
        if (pr !== undefined) gridNode.passRow = pr
        if (fr !== undefined) gridNode.failRow = fr
      }

      gridNodes.push(gridNode)
    })
  }

  const maxRank = Math.max(0, ...Array.from(byRank.keys()).filter((r) => {
    const group = byRank.get(r)!
    return group.some((n) => n.id !== startId)
  }))
  const maxCols = Math.max(2, ...Array.from(byRank.values()).map((g) => {
    // don't count the start node
    return g.filter((n) => n.id !== startId).length
  }))

  const rowCount = maxRank + 1
  const colCount = Math.max(2, maxCols)

  return { nodes: gridNodes, rowCount, colCount }
}

// ─── Extract node data back to flat record ─────────────────────────────────────

function extractData(n: GraphNode): Record<string, unknown> {
  switch (n.type) {
    case 'scene':       return { prompt: n.prompt, location: n.location ?? '', year: n.year ?? '', atmosphere: n.atmosphere ?? '' }
    case 'gate':        return { passCondition: n.passCondition, rubric: n.rubric ?? '', maxAttempts: n.maxAttempts ?? 3, conceptTag: n.conceptTag ?? '' }
    case 'xp':          return { concept: n.concept }
    case 'image':       return { prompt: n.prompt ?? '', imageData: n.imageData ?? '' }
    case 'chess_game':  return { fen: n.fen, caption: n.caption ?? '', analyzeOnMove: n.analyzeOnMove ?? false, playerColor: n.playerColor ?? 'w' }
    case 'simulation':  return { simType: n.simType, description: n.description, simConfig: n.simConfig }
    case 'location':    return { name: n.name, year: n.year ?? '', atmosphere: n.atmosphere }
    case 'character':   return { name: n.name, role: n.role, voice: n.voice, agenda: n.agenda ?? '', mood: n.mood ?? 'neutral' }
    case 'npc_dialogue':return { character: n.character, style: n.style, prompt: n.prompt }
    case 'tool_call':   return { toolName: n.toolName, toolArgs: n.toolArgs }
    case 'end':
    case 'start':
    case 'condition':
    case 'fork':
    case 'merge':
    default:
      return {}
  }
}
