import type { Edge, Node } from '@xyflow/react'
import type { Graph, Wire } from '@shared/across/types'

export function serializeToGraph(
  nodes: Node[],
  edges: Edge[],
  graphId: string,
  characterId: string,
  narratorContext?: string,
  characters?: Array<{ name: string; voice: string }>
): Graph {
  const startNode = nodes.find((n) => n.type === 'start')
  if (!startNode) throw new Error('Graph must have a start node')

  // Build wire lists per source node, preserving edge order
  const wiresBySource = new Map<string, Wire[]>()
  for (const edge of edges) {
    const wires = wiresBySource.get(edge.source) ?? []
    const condition = (edge.data?.condition as string | undefined) || undefined
    wires.push({ id: edge.id, targetNodeId: edge.target, condition, sourceHandle: edge.sourceHandle ?? undefined })
    wiresBySource.set(edge.source, wires)
  }

  const graphNodes: Graph['nodes'] = {}

  for (const node of nodes) {
    const wires = wiresBySource.get(node.id) ?? []
    const d = node.data as Record<string, unknown>
    const base = { id: node.id, wires }

    switch (node.type) {
      case 'start':
        graphNodes[node.id] = { ...base, type: 'start' }
        break
      case 'end':
        graphNodes[node.id] = { ...base, type: 'end' }
        break
      case 'scene':
        graphNodes[node.id] = {
          ...base,
          type: 'scene',
          prompt: (d.prompt as string) ?? '',
        }
        break
      case 'tool_call': {
        let toolArgs: Record<string, unknown> = {}
        try {
          toolArgs = JSON.parse((d.toolArgs as string) || '{}')
        } catch {
          toolArgs = {}
        }
        graphNodes[node.id] = {
          ...base,
          type: 'tool_call',
          toolName: (d.toolName as string) ?? '',
          toolArgs,
        }
        break
      }
      case 'condition':
        graphNodes[node.id] = { ...base, type: 'condition' }
        break
      case 'gate':
        graphNodes[node.id] = {
          ...base,
          type: 'gate',
          passCondition: (d.passCondition as string) ?? 'false',
          rubric: (d.rubric as string) || undefined,
          maxAttempts: (d.maxAttempts as number) || undefined,
          conceptTag: (d.conceptTag as string) || undefined,
        }
        break
      case 'xp':
        graphNodes[node.id] = {
          ...base,
          type: 'xp',
          concept: (d.concept as string) ?? '',
        }
        break
      case 'image':
        graphNodes[node.id] = {
          ...base,
          type: 'image',
          prompt: (d.prompt as string) ?? '',
          ...(d.imageData ? { imageData: d.imageData as string } : {}),
        }
        break
      case 'chess_game':
        graphNodes[node.id] = {
          ...base,
          type: 'chess_game',
          fen: (d.fen as string) || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          caption: (d.caption as string) || undefined,
          analyzeOnMove: (d.analyzeOnMove as boolean) ?? false,
          playerColor: (d.playerColor as 'w' | 'b') ?? 'w',
        }
        break
      case 'location':
        graphNodes[node.id] = {
          ...base,
          type: 'location',
          name: (d.name as string) ?? '',
          year: (d.year as string) || undefined,
          atmosphere: (d.atmosphere as string) ?? '',
        }
        break
      case 'character':
        graphNodes[node.id] = {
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
        graphNodes[node.id] = {
          ...base,
          type: 'npc_dialogue',
          character: (d.character as string) ?? '',
          style: ((d.style as string) ?? 'socratic') as 'socratic' | 'demonstration' | 'challenge' | 'story',
          prompt: (d.prompt as string) ?? '',
        }
        break
      case 'fork':
        graphNodes[node.id] = { ...base, type: 'fork' }
        break
      case 'merge':
        graphNodes[node.id] = { ...base, type: 'merge' }
        break
    }
  }

  return {
    id: graphId,
    characterId,
    startNodeId: startNode.id,
    nodes: graphNodes,
    ...(narratorContext?.trim() ? { narratorContext: narratorContext.trim() } : {}),
    ...(characters?.length ? { characters } : {}),
  }
}

/** Convert a Claude-generated node/edge list back to React Flow format. */
export function deserializeToFlow(
  rawNodes: Array<{ id: string; type: string; position: { x: number; y: number }; data: Record<string, unknown> }>,
  rawEdges: Array<{ id: string; source: string; target: string; data?: Record<string, unknown> }>
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = rawNodes.map((n, i) => {
    let data = n.data ?? {}
    // tool_call toolArgs may arrive as an object from the generator — normalise to string
    if (n.type === 'tool_call' && typeof data.toolArgs === 'object' && data.toolArgs !== null) {
      data = { ...data, toolArgs: JSON.stringify(data.toolArgs, null, 2) }
    }
    return {
      id: n.id,
      type: n.type,
      position: n.position ?? { x: 200, y: 80 + i * 160 },
      data,
    }
  })
  const edges: Edge[] = rawEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    type: 'condition',
    data: { condition: (e.data?.condition as string) ?? '' },
  }))
  return { nodes, edges }
}

/** Default data for a newly created node of a given type. */
export function defaultNodeData(type: string): Record<string, unknown> {
  switch (type) {
    case 'scene':
      return { prompt: '' }
    case 'tool_call':
      return { toolName: '', toolArgs: '{}' }
    case 'gate':
      return { passCondition: '', maxAttempts: 3 }
    case 'xp':
      return { concept: '' }
    case 'image':
      return { imageKey: '' }
    case 'chess_game':
      return { fen: '', caption: '', analyzeOnMove: false, playerColor: 'w' }
    case 'location':
      return { name: '', year: '', atmosphere: '' }
    case 'character':
      return { name: '', role: 'mentor', voice: '', agenda: '', mood: 'neutral' }
    case 'npc_dialogue':
      return { character: '', style: 'socratic', prompt: '' }
    default:
      return {}
  }
}
