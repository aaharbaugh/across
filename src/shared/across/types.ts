// ─── Node Types ────────────────────────────────────────────────────────────────

/**
 * scene      - The primary content node. Claude generates content based on
 *              generatorPrompt, conducts the interaction, then blocks for
 *              student response. On retry loops, retryPrompt is used instead
 *              (or generatorPrompt + attempt count if retryPrompt is absent).
 * tool_call  - Invoke an MCP tool (e.g. chess board); blocks until tool returns.
 * condition  - Pure routing — evaluates wire conditions and branches. No content.
 * gate       - Blocks until passCondition is true. Drives retry loops back to scene.
 * xp         - Awards XP + records a learned concept. Auto-advances.
 * image      - Display a scene/portrait image. Auto-advances.
 * start      - Entry point. Auto-advances.
 * end        - Encounter complete.
 */
export type NodeType = 'scene' | 'tool_call' | 'condition' | 'gate' | 'xp' | 'image' | 'chess_game' | 'simulation' | 'start' | 'end' | 'location' | 'character' | 'npc_dialogue' | 'fork' | 'merge'

// ─── Wires ─────────────────────────────────────────────────────────────────────

/**
 * A directed edge between two nodes.
 * condition is a JS expression evaluated against ExecutorScope.
 * First wire whose condition is truthy (or has no condition) wins.
 */
export interface Wire {
  id: string
  targetNodeId: string
  condition?: string
  sourceHandle?: string  // 'pass' | 'fail' | undefined
}

// ─── Nodes ─────────────────────────────────────────────────────────────────────

interface BaseNode {
  id: string
  type: NodeType
  wires: Wire[]
}

export interface StartNode extends BaseNode {
  type: 'start'
}

export interface EndNode extends BaseNode {
  type: 'end'
}

/**
 * The primary content unit. Claude generates structured JSON blocks from the prompt.
 * Supports {{variable}} interpolation. Claude decides all content, layout, and
 * any interactive elements (choices, chess boards, etc.).
 */
export interface SceneNode extends BaseNode {
  type: 'scene'
  /** Prompt describing the scene/challenge for Claude. Supports {{variable}} interpolation. */
  prompt: string
  /** Optional location context — injected as variables before the prompt runs. */
  location?: string
  year?: string
  atmosphere?: string
}

/** Invoke an MCP tool by name with args (may contain {{variable}} references). */
export interface ToolCallNode extends BaseNode {
  type: 'tool_call'
  toolName: string
  toolArgs: Record<string, unknown>
}

/**
 * Pure routing node — no action emitted.
 * Wire conditions are evaluated in order; first match advances.
 */
export interface ConditionNode extends BaseNode {
  type: 'condition'
}

/**
 * Blocks until passCondition evaluates true against ExecutorScope.
 * On failure, wires typically loop back to a scene node for a retry.
 * Tracks attempt count; emits 'stuck' when maxAttempts exceeded.
 *
 * If rubric is set, the runner performs a blind evaluation of the student's
 * free-text response and injects scored variables:
 *   variables.eval_confidence  (0–1)
 *   variables.eval_accuracy    (0–1)
 *   variables.eval_creativity  (0–1)
 *   variables.eval_reasoning   (boolean)
 * passCondition can then reference these, e.g. "variables.eval_accuracy > 0.7"
 */
export interface GateNode extends BaseNode {
  type: 'gate'
  /** JS expression evaluated against ExecutorScope to determine if gate passes. */
  passCondition: string
  /**
   * What the student needs to demonstrate — evaluated blindly by a separate
   * Claude call that never sees the narrative or conversation history.
   */
  rubric?: string
  maxAttempts?: number
  /**
   * If set, marks this concept as demonstrated when the gate passes.
   * The concept is added to state.conceptsLearned automatically — no separate
   * Concept node needed for simple linear graphs.
   */
  conceptTag?: string
}

/** Marks a concept as demonstrated. Auto-advances. */
export interface XPNode extends BaseNode {
  type: 'xp'
  concept: string
}

export interface ImageNode extends BaseNode {
  type: 'image'
  /** Prompt used to generate the image at design time. */
  prompt: string
  /** Pre-generated image as a base64 data URL. Empty until generated in the editor. */
  imageData?: string
}

/**
 * Interactive physics/math simulation. Blocks until the student submits results.
 * Config is generated at design time via Claude — stored as JSON in the node.
 * On submit, outputVars (landingX, flightTime, maxHeight, success, etc.) are
 * merged into ExecutorState.variables so gate conditions can reference them.
 */
export interface SimulationNode extends BaseNode {
  type: 'simulation'
  /** Which engine to run — only 'projectile' for now, more types planned. */
  simType: 'projectile'
  /** Natural-language description written by the teacher, used to generate simConfig. */
  description: string
  /** Generated JSON config — parameterises the simulation engine at encounter time. */
  simConfig: Record<string, unknown>
}

export interface ChessGameNode extends BaseNode {
  type: 'chess_game'
  fen: string
  caption?: string
  analyzeOnMove?: boolean
  playerColor?: 'w' | 'b'
}

export interface LocationNode extends BaseNode {
  type: 'location'
  name: string
  year?: string
  atmosphere: string  // 2-3 sensory details
}

export interface CharacterNode extends BaseNode {
  type: 'character'
  name: string
  role: 'mentor' | 'antagonist' | 'peer' | 'witness'
  voice: string      // personality/speech style description
  agenda?: string    // what they want from this scene
  mood?: string      // current emotional state: 'neutral' | 'impatient' | 'impressed' | 'curious'
}

export interface NPCDialogueNode extends BaseNode {
  type: 'npc_dialogue'
  character: string   // name of the character speaking
  style: 'socratic' | 'demonstration' | 'challenge' | 'story'
  prompt: string      // what the character wants to convey or ask
}

/**
 * Fork: fires ALL outgoing wires simultaneously (not first-match).
 * Each branch runs until it hits a Merge node. Branches share state.
 * Branches should contain only auto-advancing nodes (location, character, xp, image).
 */
export interface ForkNode extends BaseNode {
  type: 'fork'
}

/**
 * Merge: synchronisation point for parallel Fork branches.
 * Stops branch execution so Fork can collect all branches, then
 * continues execution along its single outgoing wire.
 */
export interface MergeNode extends BaseNode {
  type: 'merge'
}

export type GraphNode =
  | StartNode
  | EndNode
  | SceneNode
  | ToolCallNode
  | ConditionNode
  | GateNode
  | XPNode
  | ImageNode
  | ChessGameNode
  | SimulationNode
  | LocationNode
  | CharacterNode
  | NPCDialogueNode
  | ForkNode
  | MergeNode

// ─── Graph ─────────────────────────────────────────────────────────────────────

/**
 * Visual theme for an encounter. Stored on the graph and applied as CSS custom
 * properties when a student enters the experience. All values are valid CSS strings.
 * Falls back to the default light theme when absent.
 */
export interface EncounterTheme {
  /** Short display name, e.g. "Deep Space" */
  name: string
  /** Page background — any CSS color or gradient */
  bg: string
  /** Card / input surface color */
  surface: string
  /** Primary narrative prose color */
  text: string
  /** Secondary / muted text color */
  textMuted: string
  /** Primary accent — buttons, XP pill, highlights */
  accent: string
  /** Soft tint of accent — chip backgrounds, hover states */
  accentSoft: string
  /** Border / divider color */
  border: string
  /** Scene header card background (CSS gradient recommended) */
  sceneBg: string
  /** Scene header text color */
  sceneText: string
  /** Body / prose font-family string */
  fontBody: string
}

export interface Graph {
  id: string
  name?: string
  characterId: string
  startNodeId: string
  nodes: Record<string, GraphNode>
  /** Custom world/setting description for the narrator. Overrides the default "time traveler" context. */
  narratorContext?: string
  /** Character voice definitions. Each entry tells Claude how this character speaks. */
  characters?: Array<{ name: string; voice: string }>
  /** Optional visual theme applied to the encounter page. */
  theme?: EncounterTheme
}

// ─── Executor State ────────────────────────────────────────────────────────────

export type ExecutorStatus =
  | 'running'          // actively processing
  | 'awaiting_input'   // waiting for student response after scene generation
  | 'awaiting_tool'    // waiting for MCP tool result
  | 'complete'         // encounter finished
  | 'stuck'            // gate maxAttempts exceeded

export interface ExecutorState {
  currentNodeId: string
  variables: Record<string, unknown>
  flags: string[]
  /** Attempt counter for the active gate node; reset to 0 when gate passes or node changes. */
  attempts: number
  xp: number
  conceptsLearned: string[]
  status: ExecutorStatus
}

// ─── Actions ───────────────────────────────────────────────────────────────────

/**
 * Actions are instructions to the caller — the executor never performs them.
 * The caller handles each action, then calls step() or resume() to continue.
 */
export type ExecutorAction =
  | {
      type: 'generate_scene'
      /** Interpolated scene prompt for Claude. */
      prompt: string
      /** Current attempt count — passed so Claude can vary approach on retries. */
      attempts: number
    }
  | { type: 'invoke_tool'; toolName: string; args: Record<string, unknown> }
  | { type: 'generate_npc_dialogue'; character: string; style: string; prompt: string }
  | { type: 'mark_concept'; concept: string }
  | { type: 'show_image'; prompt: string; imageData?: string }
  | { type: 'show_chess_game'; fen: string; caption?: string; analyzeOnMove?: boolean; playerColor?: 'w' | 'b' }
  | { type: 'show_simulation'; simType: string; simConfig: Record<string, unknown> }
  | { type: 'complete' }
  | { type: 'stuck'; attempts: number }

// ─── Step Result ───────────────────────────────────────────────────────────────

export interface StepResult {
  state: ExecutorState
  actions: ExecutorAction[]
}

// ─── Resume Payload ────────────────────────────────────────────────────────────

export interface ResumePayload {
  variables?: Record<string, unknown>
  flags?: string[]
}

// ─── Condition Evaluation Scope ────────────────────────────────────────────────

export interface ExecutorScope {
  variables: Record<string, unknown>
  flags: string[]
  xp: number
  attempts: number
}

// ─── Block Kit ─────────────────────────────────────────────────────────────────
//
// Structured UI blocks rendered inside chat messages (like Slack's Block Kit).
// Three categories:
//   static      — defined in the graph, rendered as-is (portrait, image, chess)
//   dynamic     — emitted by Claude during scene generation (info_card, progress)
//   interactive — student input; clicking sets variables and triggers resume
//

export type BlockDefinition =
  | {
      /** Narrative prose — rendered as paragraphs with basic markdown */
      type: 'text'
      content: string
    }
  | {
      type: 'character'
      /** Character portrait image key, e.g. 'fischer_portrait' */
      imageKey: string
      name: string
      title?: string
    }
  | {
      type: 'image'
      imageData?: string   // base64 data URL
      caption?: string
    }
  | {
      type: 'chess_board'
      /** FEN string for the position */
      fen: string
      caption?: string
    }
  | {
      type: 'choice'
      /** Label shown above the buttons */
      prompt?: string
      options: Array<{ label: string; value: string }>
      /** Variable name to set in ExecutorState.variables when a choice is made */
      variableName: string
    }
  | {
      type: 'info_card'
      title: string
      body: string
      /** accent | success | warning | error */
      variant?: 'accent' | 'success' | 'warning' | 'error'
    }
  | {
      type: 'progress'
      label?: string
      current: number
      max: number
    }
  | {
      type: 'divider'
    }
  | {
      /**
       * Cinematic title card opening a scene — location, year, mood line.
       * Always the first block in a scene. Rendered full-width, dark, atmospheric.
       */
      type: 'scene_header'
      location: string
      year: string
      /** One-line mood or subtitle — e.g. "World Chess Championship · Game 6" */
      subtitle?: string
    }
  | {
      /**
       * A line of in-character dialogue from a named speaker.
       * Rendered with a distinct color and the speaker's name, like a game dialogue box.
       * Use this instead of `text` whenever a specific character is speaking.
       */
      type: 'dialogue'
      speaker: string
      text: string
      /**
       * Optional hex color for this speaker. If omitted, a color is derived
       * from the speaker name so the same character always gets the same color.
       */
      color?: string
    }
  | {
      /**
       * Interactive chess game rendered as a persistent side panel.
       * Student can drag pieces to make moves. AI analyses after each move.
       */
      type: 'chess_game'
      fen: string
      caption?: string
      /** If true, AI will analyse after each student move */
      analyzeOnMove?: boolean
      /** Which side the student plays ('w' | 'b') */
      playerColor?: 'w' | 'b'
    }
  | {
      /**
       * Declarative Three.js 3D scene — rendered by ThreeSceneRenderer.
       * No code execution: scene is a JSON config interpreted by a pre-built renderer.
       * Used for molecules (PDB/PubChem), earthquake globes, solar system, art gallery views.
       */
      type: 'three_scene'
      scene: Record<string, unknown>
      label?: string
    }
  | {
      /** Astronomy planet data card with size comparison and stats. */
      type: 'planet_card'
      name: string
      distanceAU: number
      orbitalPeriodYears: number
      diameterKm: number
      moons: number
      gravityRelative: number  // 1.0 = Earth surface gravity
      sizeVsEarth: number      // diameterKm / Earth diameterKm
      color: string            // representative planet color hex
      description: string
    }
  | {
      /** Side-by-side planet comparison card. */
      type: 'planet_compare'
      planet1: { name: string; distanceAU: number; orbitalPeriodYears: number; diameterKm: number; moons: number; gravityRelative: number; sizeVsEarth: number; color: string; description: string }
      planet2: { name: string; distanceAU: number; orbitalPeriodYears: number; diameterKm: number; moons: number; gravityRelative: number; sizeVsEarth: number; color: string; description: string }
      sizeFactor: number
      gravityFactor: number
      distanceFactor: number
    }
  | {
      /** Math function plot rendered on a canvas. */
      type: 'math_plot'
      expression: string        // e.g. "sin(x)", "x^2 - 3*x + 2"
      xMin: number
      xMax: number
      yMin?: number             // auto-scaled if omitted
      yMax?: number
      label?: string            // chart title
      markX?: number[]          // x values to highlight with dots
    }
  | {
      /** Museum artwork — floating image with expand-to-full option. */
      type: 'artwork'
      url: string
      title?: string
      artist?: string
      year?: string
      museum?: string
    }
