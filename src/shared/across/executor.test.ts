import { describe, expect, it } from 'vitest'
import { createInitialState, resume, step } from './executor'
import type { ExecutorState, Graph } from './types'

// ─── Helpers ───────────────────────────────────────────────────────────────────

function stateAt(nodeId: string, overrides: Partial<ExecutorState> = {}): ExecutorState {
  return {
    currentNodeId: nodeId,
    variables: {},
    flags: [],
    attempts: 0,
    xp: 0,
    conceptsLearned: [],
    status: 'running',
    ...overrides,
  }
}

// ─── Simple graphs ─────────────────────────────────────────────────────────────

/** start → scene → end */
const sceneGraph: Graph = {
  id: 'scene',
  characterId: 'test',
  startNodeId: 'start',
  nodes: {
    start: { id: 'start', type: 'start', wires: [{ id: 'w1', targetNodeId: 'scene' }] },
    scene: {
      id: 'scene',
      type: 'scene',
      prompt: 'Welcome, {{name}}! Begin the lesson.',
      wires: [{ id: 'w2', targetNodeId: 'end' }],
    },
    end: { id: 'end', type: 'end', wires: [] },
  },
}

/** start → gate → reward → end  (gate fails → back to gate until pass) */
const gateGraph: Graph = {
  id: 'gate',
  characterId: 'test',
  startNodeId: 'start',
  nodes: {
    start: { id: 'start', type: 'start', wires: [{ id: 'w1', targetNodeId: 'gate' }] },
    gate: {
      id: 'gate',
      type: 'gate',
      passCondition: 'variables.passed === true',
      maxAttempts: 3,
      wires: [{ id: 'w2', targetNodeId: 'reward' }],
    },
    reward: { id: 'reward', type: 'xp', concept: 'tactics', wires: [{ id: 'w3', targetNodeId: 'end' }] },
    end: { id: 'end', type: 'end', wires: [] },
  },
}

/** start → condition → path_a or path_b → end */
const conditionGraph: Graph = {
  id: 'condition',
  characterId: 'test',
  startNodeId: 'start',
  nodes: {
    start: { id: 'start', type: 'start', wires: [{ id: 'w1', targetNodeId: 'branch' }] },
    branch: {
      id: 'branch',
      type: 'condition',
      wires: [
        { id: 'w2', targetNodeId: 'path_a', condition: 'variables.score > 50' },
        { id: 'w3', targetNodeId: 'path_b' },
      ],
    },
    path_a: { id: 'path_a', type: 'scene', prompt: 'High score path!', wires: [{ id: 'w4', targetNodeId: 'end' }] },
    path_b: { id: 'path_b', type: 'scene', prompt: 'Keep trying path.', wires: [{ id: 'w5', targetNodeId: 'end' }] },
    end: { id: 'end', type: 'end', wires: [] },
  },
}

// ─── Full Fischer encounter ────────────────────────────────────────────────────
//
// Pattern: start → image → scene → tool → gate ─(pass)→ xp → scene(outro) → end
//                                             └─(fail)→ scene(retry)──────┘
//
// The gate on fail loops back to the intro scene for a retry with retryPrompt.

const fischerGraph: Graph = {
  id: 'fischer',
  characterId: 'fischer',
  startNodeId: 'start',
  nodes: {
    start: {
      id: 'start', type: 'start',
      wires: [{ id: 'w-start', targetNodeId: 'portrait' }],
    },
    portrait: {
      id: 'portrait', type: 'image', prompt: 'Fischer at Reykjavik 1972', imageData: '',
      wires: [{ id: 'w-portrait', targetNodeId: 'intro' }],
    },
    intro: {
      id: 'intro', type: 'scene',
      prompt: 'Introduce Fischer and the 1972 Reykjavik position to {{name}}.',
      wires: [{ id: 'w-intro', targetNodeId: 'chess' }],
    },
    chess: {
      id: 'chess', type: 'tool_call', toolName: 'chess_position',
      toolArgs: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3' },
      wires: [{ id: 'w-chess', targetNodeId: 'gate' }],
    },
    gate: {
      id: 'gate', type: 'gate',
      passCondition: 'variables.explained === true',
      maxAttempts: 3,
      wires: [
        { id: 'w-gate-pass', targetNodeId: 'reward', condition: 'variables.explained === true' },
        { id: 'w-gate-retry', targetNodeId: 'intro' },  // loop back for retry
      ],
    },
    reward: {
      id: 'reward', type: 'xp', concept: 'tactical calculation',
      wires: [{ id: 'w-reward', targetNodeId: 'outro' }],
    },
    outro: {
      id: 'outro', type: 'scene',
      prompt: 'Fischer congratulates {{name}} on understanding the position.',
      wires: [{ id: 'w-outro', targetNodeId: 'end' }],
    },
    end: { id: 'end', type: 'end', wires: [] },
  },
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('createInitialState', () => {
  it('positions state at the graph start node', () => {
    const state = createInitialState(sceneGraph)
    expect(state.currentNodeId).toBe('start')
    expect(state.xp).toBe(0)
    expect(state.status).toBe('running')
  })
})

describe('scene node', () => {
  it('emits generate_scene with interpolated prompt and blocks', () => {
    const state = { ...createInitialState(sceneGraph), variables: { name: 'Aaron' } }
    const result = step(sceneGraph, state)

    expect(result.actions).toHaveLength(1)
    expect(result.actions[0]).toEqual({
      type: 'generate_scene',
      prompt: 'Welcome, Aaron! Begin the lesson.',
      imageKey: undefined,
      attempts: 0,
    })
    expect(result.state.status).toBe('awaiting_input')
    expect(result.state.currentNodeId).toBe('scene')
  })

  it('passes attempt count on retry so Claude can vary approach', () => {
    const state = stateAt('scene', { attempts: 1, variables: { name: 'Aaron' } })
    const result = step(sceneGraph, state)

    expect(result.actions[0]).toMatchObject({
      type: 'generate_scene',
      prompt: 'Welcome, Aaron! Begin the lesson.',
      attempts: 1,
    })
  })

  it('advances past scene after resume and completes', () => {
    const state = createInitialState(sceneGraph)
    const blocked = step(sceneGraph, state)
    const result = resume(sceneGraph, blocked.state)

    expect(result.actions).toHaveLength(1)
    expect(result.actions[0]).toEqual({ type: 'complete' })
    expect(result.state.status).toBe('complete')
  })
})

describe('gate node', () => {
  it('fails and emits stuck after maxAttempts', () => {
    let state = stateAt('gate', { attempts: 0 })
    // attempt 1 → gate fails, re-evaluates but no pass wire match, stuck check
    // Actually with the new gate logic, failing gate follows its fail wire
    // gateGraph has only one wire (to reward, no condition) so failing gate
    // will follow that wire... let me check the gateGraph structure

    // gateGraph gate wires: [{ id: 'w2', targetNodeId: 'reward' }] - no condition
    // So gate failing will follow the only wire (to reward) - this is wrong for gateGraph
    // gateGraph doesn't have a retry loop, so gate failure at maxAttempts → stuck
    state = stateAt('gate', { attempts: 2 })
    const result = step(gateGraph, state)
    expect(result.actions[0]).toEqual({ type: 'stuck', attempts: 3 })
    expect(result.state.status).toBe('stuck')
  })

  it('passes gate when condition is true and marks concept', () => {
    const state = stateAt('gate', { variables: { passed: true } })
    const result = step(gateGraph, state)

    expect(result.actions.map((a) => a.type)).toEqual(['mark_concept', 'complete'])
    expect(result.state.conceptsLearned).toContain('tactics')
  })

  it('resets attempts to 0 after gate passes via resume', () => {
    const state = stateAt('gate', { attempts: 2 })
    const result = resume(gateGraph, state, { variables: { passed: true } })
    expect(result.state.attempts).toBe(0)
    expect(result.state.conceptsLearned).toContain('tactics')
  })
})

describe('condition node', () => {
  it('routes to scene with high-score prompt when score > 50', () => {
    const state = stateAt('branch', { variables: { score: 75 } })
    const result = step(conditionGraph, state)
    expect(result.actions[0]).toMatchObject({ type: 'generate_scene', prompt: 'High score path!' })
  })

  it('routes to fallback scene when score <= 50', () => {
    const state = stateAt('branch', { variables: { score: 30 } })
    const result = step(conditionGraph, state)
    expect(result.actions[0]).toMatchObject({ type: 'generate_scene', prompt: 'Keep trying path.' })
  })
})

describe('image node', () => {
  it('emits show_image and auto-advances', () => {
    const graph: Graph = {
      id: 'img', characterId: 'test', startNodeId: 'img',
      nodes: {
        img: { id: 'img', type: 'image', prompt: 'scene prompt', imageData: 'base64data', wires: [{ id: 'w', targetNodeId: 'end' }] },
        end: { id: 'end', type: 'end', wires: [] },
      },
    }
    const result = step(graph, stateAt('img'))
    expect(result.actions.map((a) => a.type)).toEqual(['show_image', 'complete'])
    expect(result.actions[0]).toMatchObject({ prompt: 'scene prompt', imageData: 'base64data' })
  })
})

describe('full Fischer encounter', () => {
  it('start → image → scene(intro) blocks for generation', () => {
    const state = { ...createInitialState(fischerGraph), variables: { name: 'Aaron' } }
    const result = step(fischerGraph, state)

    expect(result.actions.map((a) => a.type)).toEqual(['show_image', 'generate_scene'])
    expect(result.actions[0]).toMatchObject({ imageKey: 'fischer_reykjavik' })
    expect(result.actions[1]).toMatchObject({
      type: 'generate_scene',
      attempts: 0,
      prompt: 'Introduce Fischer and the 1972 Reykjavik position to Aaron.',
    })
    expect(result.state.status).toBe('awaiting_input')
    expect(result.state.currentNodeId).toBe('intro')
  })

  it('after intro scene, advances to chess tool', () => {
    const state = stateAt('intro', { variables: { name: 'Aaron' } })
    const result = resume(fischerGraph, state)

    expect(result.actions.map((a) => a.type)).toEqual(['invoke_tool'])
    expect(result.state.status).toBe('awaiting_tool')
    expect(result.state.currentNodeId).toBe('chess')
  })

  it('after tool returns, gate fails → loops back to intro scene with retryPrompt', () => {
    const state = stateAt('chess', { variables: { name: 'Aaron' } })
    // Resume from tool (no explanation yet)
    const result = resume(fischerGraph, state)

    // Gate fails → follows retry wire back to intro scene
    expect(result.actions.map((a) => a.type)).toEqual(['generate_scene'])
    expect(result.actions[0]).toMatchObject({
      type: 'generate_scene',
      attempts: 1,
      prompt: 'Fischer tries a different explanation for Aaron who is struggling.',
    })
    expect(result.state.attempts).toBe(1)
  })

  it('gate passes when explained → concept marked + outro scene (blocks), then complete on resume', () => {
    const state = stateAt('gate', { variables: { name: 'Aaron', explained: true } })
    const result = step(fischerGraph, state)

    // gate passes → concept node auto-advances → outro scene blocks
    expect(result.actions.map((a) => a.type)).toEqual(['mark_concept', 'generate_scene'])
    expect(result.state.conceptsLearned).toContain('tactical calculation')
    expect(result.state.status).toBe('awaiting_input')

    // student acknowledges outro → complete
    const final = resume(fischerGraph, result.state)
    expect(final.actions.map((a) => a.type)).toEqual(['complete'])
    expect(final.state.status).toBe('complete')
  })

  it('full happy path from initial state to complete', () => {
    let state: ExecutorState = { ...createInitialState(fischerGraph), variables: { name: 'Aaron' } }

    // 1. Start → image → intro scene
    let result = step(fischerGraph, state)
    expect(result.state.currentNodeId).toBe('intro')
    state = result.state

    // 2. Student responds to intro → advances to chess tool
    result = resume(fischerGraph, state)
    expect(result.state.currentNodeId).toBe('chess')
    state = result.state

    // 3. Tool returns, no explanation yet → gate fails, retry intro
    result = resume(fischerGraph, state)
    expect(result.state.attempts).toBe(1)
    expect(result.state.currentNodeId).toBe('intro')
    state = result.state

    // 4. Student responds to retry → advances to chess tool again
    result = resume(fischerGraph, state)
    expect(result.state.currentNodeId).toBe('chess')
    state = result.state

    // 5. Tool returns, student explained correctly → gate passes → concept marked → outro scene (blocks)
    result = resume(fischerGraph, state, { variables: { explained: true } })
    expect(result.state.status).toBe('awaiting_input')
    expect(result.state.conceptsLearned).toContain('tactical calculation')

    // 6. Student acknowledges outro → complete
    result = resume(fischerGraph, result.state)
    expect(result.state.status).toBe('complete')
  })

  it('gets stuck after 3 failed gate attempts', () => {
    // Start from chess (tool_call) each time, carrying the attempt count forward
    let state = stateAt('chess', { variables: { name: 'Aaron' }, attempts: 0 })

    // attempt 1: chess → gate fails (attempts 0→1) → intro scene blocks
    let result = resume(fischerGraph, state)
    expect(result.state.attempts).toBe(1)
    expect(result.state.currentNodeId).toBe('intro')

    // attempt 2: respond to intro → chess tool → gate fails (attempts 1→2) → intro scene
    result = resume(fischerGraph, result.state)           // respond to intro → chess
    expect(result.state.currentNodeId).toBe('chess')
    result = resume(fischerGraph, result.state)           // chess → gate fails → intro
    expect(result.state.attempts).toBe(2)

    // attempt 3: respond to intro → chess tool → gate fails (attempts 2→3 >= maxAttempts) → stuck
    result = resume(fischerGraph, result.state)           // respond to intro → chess
    result = resume(fischerGraph, result.state)           // chess → gate → stuck
    expect(result.state.status).toBe('stuck')
    expect(result.actions[0]).toEqual({ type: 'stuck', attempts: 3 })
  })
})

describe('error handling', () => {
  it('throws on unknown node id', () => {
    expect(() => step(sceneGraph, stateAt('nonexistent'))).toThrow('Node not found')
  })

  it('falls through to next wire when condition expression is invalid', () => {
    const graph: Graph = {
      id: 'bad', characterId: 'test', startNodeId: 'branch',
      nodes: {
        branch: {
          id: 'branch', type: 'condition',
          wires: [
            { id: 'w1', targetNodeId: 'a', condition: 'this is not valid javascript !!!' },
            { id: 'w2', targetNodeId: 'b' },
          ],
        },
        a: { id: 'a', type: 'end', wires: [] },
        b: { id: 'b', type: 'end', wires: [] },
      },
    }
    const result = step(graph, stateAt('branch'))
    expect(result.state.currentNodeId).toBe('b')
  })
})
