import type {
  CharacterNode,
  ExecutorAction,
  ExecutorScope,
  ExecutorState,
  Graph,
  GraphNode,
  LocationNode,
  NPCDialogueNode,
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
      const sceneNode = node as import('./types').SceneNode
      const locVars: Record<string, unknown> = {}
      if (sceneNode.location)   locVars.location   = sceneNode.location
      if (sceneNode.year)       locVars.year       = sceneNode.year
      if (sceneNode.atmosphere) locVars.atmosphere = sceneNode.atmosphere
      const mergedVars = { ...state.variables, ...locVars }
      const action: ExecutorAction = {
        type: 'generate_scene',
        prompt: interpolate(sceneNode.prompt, mergedVars),
        attempts: state.attempts,
      }
      return done({ ...state, variables: mergedVars, status: 'awaiting_input' }, [...accumulated, action])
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

      // Determine pass/fail wire sets: prefer sourceHandle-based routing,
      // fall back to legacy convention (first wire = fail loop, second = pass forward)
      const hasHandleRouting = node.wires.some((w) => w.sourceHandle === 'pass' || w.sourceHandle === 'fail')
      const passWires = hasHandleRouting
        ? node.wires.filter((w) => w.sourceHandle === 'pass')
        : node.wires.slice(1)  // legacy: second wire = pass
      const failWires = hasHandleRouting
        ? node.wires.filter((w) => w.sourceHandle === 'fail')
        : node.wires.slice(0, 1)  // legacy: first wire = fail

      if (passes) {
        const passActions: ExecutorAction[] = node.conceptTag
          ? [{ type: 'mark_concept', concept: node.conceptTag }]
          : []
        const passState: ExecutorState = node.conceptTag
          ? { ...state, attempts: 0, conceptsLearned: [...state.conceptsLearned, node.conceptTag] }
          : { ...state, attempts: 0 }
        const wire = resolveWire(passWires.length > 0 ? passWires : node.wires, toScope(passState))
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
      const wire = resolveWire(
        failWires.length > 0 ? failWires : node.wires,
        { ...toScope(state), attempts }
      )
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
      const imgNode = node as import('./types').ImageNode
      const action: ExecutorAction = { type: 'show_image', prompt: imgNode.prompt, imageData: imgNode.imageData }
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

    case 'simulation': {
      // Blocking node — pauses until the student submits simulation results.
      // The encounter runner calls resume() with outputVars (landingX, success, etc.)
      // when the student clicks Submit in the simulation panel.
      const simNode = node as import('./types').SimulationNode
      const action: ExecutorAction = {
        type: 'show_simulation',
        simType: simNode.simType,
        simConfig: simNode.simConfig,
      }
      return done(state, [...accumulated, action])
    }

    case 'location': {
      const locationNode = node as LocationNode
      const locationCtx = {
        location: locationNode.name,
        ...(locationNode.year ? { year: locationNode.year } : {}),
        atmosphere: locationNode.atmosphere,
      }
      const nextId = node.wires[0]?.targetNodeId
      const newState: ExecutorState = {
        ...state,
        variables: { ...state.variables, ...locationCtx },
      }
      if (!nextId) return done({ ...newState, status: 'complete' }, [...accumulated, { type: 'complete' }])
      return run(graph, { ...newState, currentNodeId: nextId, status: 'running' }, accumulated)
    }

    case 'character': {
      const charNode = node as CharacterNode
      const existingChars = (state.variables['characters'] as unknown[]) ?? []
      const charEntry = { name: charNode.name, role: charNode.role, voice: charNode.voice, agenda: charNode.agenda, mood: charNode.mood }
      const updatedChars = existingChars.some((c: unknown) => (c as { name: string }).name === charNode.name)
        ? existingChars.map((c: unknown) => (c as { name: string }).name === charNode.name ? charEntry : c)
        : [...existingChars, charEntry]
      const nextId = node.wires[0]?.targetNodeId
      const newState: ExecutorState = {
        ...state,
        variables: { ...state.variables, characters: updatedChars },
      }
      if (!nextId) return done({ ...newState, status: 'complete' }, [...accumulated, { type: 'complete' }])
      return run(graph, { ...newState, currentNodeId: nextId, status: 'running' }, accumulated)
    }

    case 'fork': {
      // Run ALL outgoing wires (not first-match). Each branch runs until it
      // hits a Merge node (which stops itself) or completes. State changes
      // (variables, conceptsLearned, xp) are merged across branches.
      let currentState = { ...state }
      const allActions: ExecutorAction[] = []
      let mergeNodeId: string | null = null

      for (const wire of node.wires) {
        const { state: branchState, actions } = run(graph, advance(currentState, wire.targetNodeId), [])
        allActions.push(...actions)
        currentState = {
          ...currentState,
          variables: { ...currentState.variables, ...branchState.variables },
          conceptsLearned: [...new Set([...currentState.conceptsLearned, ...branchState.conceptsLearned])],
          xp: currentState.xp + Math.max(0, branchState.xp - state.xp),
        }
        if (graph.nodes[branchState.currentNodeId]?.type === 'merge') {
          mergeNodeId = branchState.currentNodeId
        }
      }

      if (mergeNodeId) {
        // Jump past the Merge node to its first outgoing wire
        const mergeNode = graph.nodes[mergeNodeId]
        const nextWire = mergeNode?.wires[0]
        if (nextWire) {
          return run(graph, advance(currentState, nextWire.targetNodeId), [...accumulated, ...allActions])
        }
      }

      return done(currentState, [...accumulated, ...allActions])
    }

    case 'merge': {
      // Sync point for parallel branches — stop here so Fork can collect all results.
      // The Fork handler resumes execution past this node after all branches complete.
      return done(state, accumulated)
    }

    case 'npc_dialogue': {
      // Auto-advancing — queues dialogue generation without blocking for student input.
      // The content is rendered inline before the next scene or gate blocks.
      const npcNode = node as NPCDialogueNode
      const action = {
        type: 'generate_npc_dialogue' as const,
        character: npcNode.character,
        style: npcNode.style,
        prompt: interpolate(npcNode.prompt, state.variables),
      }
      const nextId = node.wires[0]?.targetNodeId
      if (!nextId) return done({ ...state, status: 'complete' }, [...accumulated, action, { type: 'complete' }])
      return run(graph, advance(state, nextId), [...accumulated, action])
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
