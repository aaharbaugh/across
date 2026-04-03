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
export type NodeType = 'scene' | 'tool_call' | 'condition' | 'gate' | 'xp' | 'image' | 'chess_game' | 'start' | 'end'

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
  /** Key referencing a committed asset (e.g. 'fischer_portrait'). */
  imageKey: string
}

export interface ChessGameNode extends BaseNode {
  type: 'chess_game'
  fen: string
  caption?: string
  analyzeOnMove?: boolean
  playerColor?: 'w' | 'b'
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

// ─── Graph ─────────────────────────────────────────────────────────────────────

export interface Graph {
  id: string
  characterId: string
  startNodeId: string
  nodes: Record<string, GraphNode>
  /** Custom world/setting description for the narrator. Overrides the default "time traveler" context. */
  narratorContext?: string
  /** Character voice definitions. Each entry tells Claude how this character speaks. */
  characters?: Array<{ name: string; voice: string }>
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
  | { type: 'mark_concept'; concept: string }
  | { type: 'show_image'; imageKey: string }
  | { type: 'show_chess_game'; fen: string; caption?: string; analyzeOnMove?: boolean; playerColor?: 'w' | 'b' }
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
      imageKey: string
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
