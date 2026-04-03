import type { BlockDefinition } from '@shared/across/types'

/**
 * What a tool returns after execution.
 * variables are merged into ExecutorState.variables so gate conditions can reference them.
 * blocks (optional) are prepended to the next assistant message.
 */
export interface ToolResult {
  variables?: Record<string, unknown>
  blocks?: BlockDefinition[]
}

export type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResult>
