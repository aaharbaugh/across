import type { ToolHandler } from './types'
import { lichess_daily_puzzle, lichess_puzzle_by_theme, lichess_cloud_eval } from './lichess'

/**
 * Pre-approved tool registry.
 * Graph authors reference tools by name in ToolCallNode.toolName.
 * Add new tools here — they are never exposed to untrusted code.
 */
export const toolRegistry: Record<string, ToolHandler> = {
  lichess_daily_puzzle,
  lichess_puzzle_by_theme,
  lichess_cloud_eval,
}

export function lookupTool(name: string): ToolHandler | undefined {
  return toolRegistry[name]
}
