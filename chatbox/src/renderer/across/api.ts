/**
 * Typed wrapper over window.electronAPI.invoke for all Across IPC channels.
 * Import from here instead of using raw channel strings.
 */
import type { ExecutorState } from '@shared/across/types'

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  window.electronAPI.invoke(channel, ...args) as Promise<T>

// ─── Graph types ──────────────────────────────────────────────────────────────

export interface GraphSummary {
  id: string
  name: string
  characterId: string
  extensionId: string | null
  createdAt: string
  updatedAt: string
}

export interface GraphDetail extends GraphSummary {
  graphJson: string
  flowJson: string
}

export const graphsApi = {
  list: () => invoke<GraphSummary[]>('across:graphs:list'),
  get: (id: string) => invoke<GraphDetail | null>('across:graphs:get', id),
  save: (data: {
    id?: string
    name: string
    characterId: string
    extensionId?: string
    graphJson: string
    flowJson: string
  }) => invoke<{ id: string }>('across:graphs:save', data),
  delete: (id: string) => invoke<void>('across:graphs:delete', id),
}

// ─── Extension types ──────────────────────────────────────────────────────────

export interface ExtensionSummary {
  id: string
  name: string
  description: string
  status: 'draft' | 'published'
  createdAt: string
  updatedAt: string
}

export interface ExtensionDetail extends ExtensionSummary {
  worldGeneratorPrompt: string
}

export const extensionsApi = {
  list: () => invoke<ExtensionSummary[]>('across:extensions:list'),
  get: (id: string) => invoke<ExtensionDetail | null>('across:extensions:get', id),
  save: (data: {
    id?: string
    name: string
    description?: string
    worldGeneratorPrompt?: string
    status?: string
  }) => invoke<{ id: string }>('across:extensions:save', data),
  delete: (id: string) => invoke<void>('across:extensions:delete', id),
}

// ─── Progress types ───────────────────────────────────────────────────────────

export interface StudentProgress {
  id: string
  studentId: string
  extensionId: string
  currentGraphId: string | null
  executorState: ExecutorState
  worldContext: Record<string, unknown> | null
  totalXp: number
  conceptsLearned: string[]
  graphsCompleted: string[]
  status: 'not_started' | 'in_progress' | 'complete'
  createdAt: string
  updatedAt: string
}

export const progressApi = {
  get: (studentId: string, extensionId: string) =>
    invoke<StudentProgress | null>('across:progress:get', { studentId, extensionId }),

  save: (data: {
    studentId: string
    extensionId: string
    currentGraphId?: string
    executorState: ExecutorState
    worldContext?: Record<string, unknown> | null
    totalXp: number
    conceptsLearned: string[]
    graphsCompleted: string[]
    status: string
  }) => invoke<{ ok: true }>('across:progress:save', data),

  reset: (studentId: string, extensionId: string) =>
    invoke<{ ok: true }>('across:progress:reset', { studentId, extensionId }),
}
