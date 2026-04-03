import type {
  ExecutorAction,
  ExecutorScope,
  ExecutorState,
  Graph,
  GraphNode,
  ResumePayload,
  StepResult,
  Wire,
} from './types'

// ─── Public API ────────────────────────────────────────────────────────────────

/**
 * Process the current node and run forward until a blocking point.
 *
 * Blocking nodes:  scene, tool_call, gate (on fail), end, stuck
 * Auto-advancing:  start, image, xp, condition
 */
export function step(graph: Graph, state: ExecutorState): StepResult {
  return run(graph, state, [])
}

/**
 * Called when an external action completes (student response, tool result).
 *
 * - Gate nodes: re-evaluate passCondition with merged state.
 * - All other blocking nodes (scene, tool_call): advance past on resume.
 */
export function resume(graph: Graph, state: ExecutorState, payload: ResumePayload = {}): StepResult {
  const merged: ExecutorState = {
    ...state,
    variables: { ...state.variables, ...payload.variables },
    flags: payload.flags ? [...new Set([...state.flags, ...payload.flags])] : state.flags,
    status: 'running',
  }

  const node = getNode(graph, merged.currentNodeId)

  if (node.type === 'gate') {
    return run(graph, merged, [])
  }

  const wire = resolveWire(node.wires, toScope(merged))
  if (!wire || wire === 'complete') {
    return done({ ...merged, status: 'complete' }, [{ type: 'complete' }])
  }
  // Don't reset attempts here — only the gate resets on pass
  return run(graph, { ...merged, currentNodeId: wire.targetNodeId }, [])
}

/** Create a fresh ExecutorState positioned at the graph's start node. */
export function createInitialState(graph: Graph): ExecutorState {
  return {
    currentNodeId: graph.startNodeId,
    variables: {},
    flags: [],
    attempts: 0,
    xp: 0,
    conceptsLearned: [],
    status: 'running',
  }
}

// ─── Internal ──────────────────────────────────────────────────────────────────

function run(graph: Graph, state: ExecutorState, accumulated: ExecutorAction[]): StepResult {
  const node = getNode(graph, state.currentNodeId)

  switch (node.type) {
    case 'start': {
      const wire = resolveWire(node.wires, toScope(state))
      if (!wire || wire === 'complete') return done({ ...state, status: 'complete' }, [...accumulated, { type: 'complete' }])
      return run(graph, advance(state, wire.targetNodeId), accumulated)
    }

    case 'end': {
      return done({ ...state, status: 'complete' }, [...accumulated, { type: 'complete' }])
    }

    case 'scene': {
      const action: ExecutorAction = {
        type: 'generate_scene',
        prompt: interpolate(node.prompt, state.variables),
        attempts: state.attempts,
      }
      return done({ ...state, status: 'awaiting_input' }, [...accumulated, action])
    }

    case 'tool_call': {
      const args = interpolateRecord(node.toolArgs, state.variables)
      return done(
        { ...state, status: 'awaiting_tool' },
        [...accumulated, { type: 'invoke_tool', toolName: node.toolName, args }]
      )
    }

    case 'condition': {
      const wire = resolveWire(node.wires, toScope(state))
      if (!wire || wire === 'complete') return done({ ...state, status: 'complete' }, [...accumulated, { type: 'complete' }])
      return run(graph, advance(state, wire.targetNodeId), accumulated)
    }

    case 'gate': {
      const passes = evaluateCondition(node.passCondition, toScope(state))
      if (passes) {
        const passActions: ExecutorAction[] = node.conceptTag
          ? [{ type: 'mark_concept', concept: node.conceptTag }]
          : []
        const passState: ExecutorState = node.conceptTag
          ? { ...state, attempts: 0, conceptsLearned: [...state.conceptsLearned, node.conceptTag] }
          : { ...state, attempts: 0 }
        const wire = resolveWire(node.wires, toScope(passState))
        if (!wire || wire === 'complete') return done({ ...passState, status: 'complete' }, [...accumulated, ...passActions, { type: 'complete' }])
        return run(graph, advance(passState, wire.targetNodeId), [...accumulated, ...passActions])
      }
      const attempts = state.attempts + 1
      const maxAttempts = node.maxAttempts ?? Infinity
      if (attempts >= maxAttempts) {
        return done(
          { ...state, attempts, status: 'stuck' },
          [...accumulated, { type: 'stuck', attempts }]
        )
      }
      const wire = resolveWire(node.wires, { ...toScope(state), attempts })
      if (!wire || wire === 'complete') return done({ ...state, attempts, status: 'stuck' }, [...accumulated, { type: 'stuck', attempts }])
      return run(graph, { ...state, attempts, currentNodeId: wire.targetNodeId, status: 'running' }, accumulated)
    }

    case 'xp': {
      const nextState: ExecutorState = {
        ...state,
        conceptsLearned: [...state.conceptsLearned, node.concept],
      }
      const action: ExecutorAction = { type: 'mark_concept', concept: node.concept }
      const wire = resolveWire(node.wires, toScope(nextState))
      if (!wire || wire === 'complete') return done({ ...nextState, status: 'complete' }, [...accumulated, action, { type: 'complete' }])
      return run(graph, advance(nextState, wire.targetNodeId), [...accumulated, action])
    }

    case 'image': {
      const action: ExecutorAction = { type: 'show_image', imageKey: node.imageKey }
      const wire = resolveWire(node.wires, toScope(state))
      if (!wire || wire === 'complete') return done({ ...state, status: 'complete' }, [...accumulated, action, { type: 'complete' }])
      return run(graph, advance(state, wire.targetNodeId), [...accumulated, action])
    }

    case 'chess_game': {
      // Blocking node — pauses here so the student can interact with the board.
      // The encounter resumes (following the wire) when the student sends a message.
      const action: ExecutorAction = {
        type: 'show_chess_game',
        fen: node.fen,
        caption: node.caption,
        analyzeOnMove: node.analyzeOnMove,
        playerColor: node.playerColor,
      }
      return done(state, [...accumulated, action])
    }
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function done(state: ExecutorState, actions: ExecutorAction[]): StepResult {
  return { state, actions }
}

function advance(state: ExecutorState, targetNodeId: string): ExecutorState {
  return { ...state, currentNodeId: targetNodeId, status: 'running' }
}

function getNode(graph: Graph, nodeId: string): GraphNode {
  const node = graph.nodes[nodeId]
  if (!node) throw new Error(`Node not found: "${nodeId}" in graph "${graph.id}"`)
  return node
}

function resolveWire(wires: Wire[], scope: ExecutorScope): Wire | 'complete' | undefined {
  const match = wires.find((wire) => !wire.condition || evaluateCondition(wire.condition, scope))
  if (match) return match
  // No matching wire — fall through to complete rather than silently stopping
  if (wires.length > 0) return 'complete'
  return undefined
}

function toScope(state: ExecutorState): ExecutorScope {
  return { variables: state.variables, flags: state.flags, xp: state.xp, attempts: state.attempts }
}

function evaluateCondition(expression: string, scope: ExecutorScope): boolean {
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('variables', 'flags', 'xp', 'attempts', `return !!(${expression})`)
    return fn(scope.variables, scope.flags, scope.xp, scope.attempts) as boolean
  } catch {
    return false
  }
}

function interpolate(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(variables[key] ?? ''))
}

function interpolateRecord(
  record: Record<string, unknown>,
  variables: Record<string, unknown>
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).map(([k, v]) => [k, typeof v === 'string' ? interpolate(v, variables) : v])
  )
}
