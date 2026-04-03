import type { ExecutorState } from '@shared/across/types'

// ─── Transport ────────────────────────────────────────────────────────────────
//
// In Electron: use window.electronAPI.invoke (IPC to main process)
// In web:      use fetch against the Next.js API
//
// VITE_API_BASE_URL is set at build time for the web target.
// Empty string means same-origin (SPA and API on the same domain).

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
const IS_WEB = import.meta.env.VITE_PLATFORM === 'web' || !window.electronAPI

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText })) as { error?: string }
    throw new Error(err.error ?? `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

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

// ─── Graphs API ───────────────────────────────────────────────────────────────

export const graphsApi = {
  list: (): Promise<GraphSummary[]> => {
    if (IS_WEB) return apiFetch('/api/graphs')
    return window.electronAPI.invoke('across:graphs:list') as Promise<GraphSummary[]>
  },

  get: (id: string): Promise<GraphDetail | null> => {
    if (IS_WEB) return apiFetch(`/api/graphs/${id}`)
    return window.electronAPI.invoke('across:graphs:get', id) as Promise<GraphDetail | null>
  },

  save: (data: {
    id?: string
    name: string
    characterId: string
    extensionId?: string
    graphJson: string
    flowJson: string
  }): Promise<{ id: string }> => {
    if (IS_WEB) return apiFetch('/api/graphs', { method: 'POST', body: JSON.stringify(data) })
    return window.electronAPI.invoke('across:graphs:save', data) as Promise<{ id: string }>
  },

  delete: (id: string): Promise<void> => {
    if (IS_WEB) return apiFetch(`/api/graphs/${id}`, { method: 'DELETE' })
    return window.electronAPI.invoke('across:graphs:delete', id) as Promise<void>
  },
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

// ─── Extensions API ───────────────────────────────────────────────────────────

export const extensionsApi = {
  list: (): Promise<ExtensionSummary[]> => {
    if (IS_WEB) return apiFetch('/api/extensions')
    return window.electronAPI.invoke('across:extensions:list') as Promise<ExtensionSummary[]>
  },

  get: (id: string): Promise<ExtensionDetail | null> => {
    if (IS_WEB) return apiFetch(`/api/extensions/${id}`)
    return window.electronAPI.invoke('across:extensions:get', id) as Promise<ExtensionDetail | null>
  },

  save: (data: {
    id?: string
    name: string
    description?: string
    worldGeneratorPrompt?: string
    status?: string
  }): Promise<{ id: string }> => {
    if (IS_WEB) return apiFetch('/api/extensions', { method: 'POST', body: JSON.stringify(data) })
    return window.electronAPI.invoke('across:extensions:save', data) as Promise<{ id: string }>
  },

  delete: (id: string): Promise<void> => {
    if (IS_WEB) return apiFetch(`/api/extensions/${id}`, { method: 'DELETE' })
    return window.electronAPI.invoke('across:extensions:delete', id) as Promise<void>
  },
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

// ─── Progress API ─────────────────────────────────────────────────────────────

export const progressApi = {
  get: (studentId: string, extensionId: string): Promise<StudentProgress | null> => {
    if (IS_WEB) return apiFetch(`/api/progress?graphId=${extensionId}`)
    return window.electronAPI.invoke('across:progress:get', { studentId, extensionId }) as Promise<StudentProgress | null>
  },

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
  }): Promise<{ ok: true }> => {
    if (IS_WEB) return apiFetch('/api/progress', {
      method: 'POST',
      body: JSON.stringify({ graphId: data.extensionId, ...data }),
    })
    return window.electronAPI.invoke('across:progress:save', data) as Promise<{ ok: true }>
  },

  reset: (studentId: string, extensionId: string): Promise<{ ok: true }> => {
    if (IS_WEB) return apiFetch(`/api/progress?graphId=${extensionId}`, { method: 'DELETE' })
    return window.electronAPI.invoke('across:progress:reset', { studentId, extensionId }) as Promise<{ ok: true }>
  },
}
