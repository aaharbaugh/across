import type { ExecutorState } from '@shared/across/types'

// ─── Platform detection ────────────────────────────────────────────────────────

const IS_WEB = import.meta.env.VITE_PLATFORM === 'web' || !window.electronAPI

// ─── Web localStorage store ───────────────────────────────────────────────────

function lsGet<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
function lsSet(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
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

const LS_GRAPHS = 'across_graphs'

const webGraphs = {
  list(): GraphSummary[] {
    const store = lsGet<Record<string, GraphDetail>>(LS_GRAPHS, {})
    return Object.values(store)
      .map(({ graphJson: _, flowJson: __, ...s }) => s)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  },
  get(id: string): GraphDetail | null {
    return lsGet<Record<string, GraphDetail>>(LS_GRAPHS, {})[id] ?? null
  },
  save(data: { id?: string; name: string; characterId: string; extensionId?: string; graphJson: string; flowJson: string }): { id: string } {
    const store = lsGet<Record<string, GraphDetail>>(LS_GRAPHS, {})
    const now = new Date().toISOString()
    const id = data.id ?? crypto.randomUUID()
    store[id] = {
      id,
      name: data.name,
      characterId: data.characterId,
      extensionId: data.extensionId ?? null,
      graphJson: data.graphJson,
      flowJson: data.flowJson,
      createdAt: store[id]?.createdAt ?? now,
      updatedAt: now,
    }
    lsSet(LS_GRAPHS, store)
    return { id }
  },
  delete(id: string) {
    const store = lsGet<Record<string, GraphDetail>>(LS_GRAPHS, {})
    delete store[id]
    lsSet(LS_GRAPHS, store)
  },
}

export const graphsApi = {
  list: (): Promise<GraphSummary[]> => {
    if (IS_WEB) return Promise.resolve(webGraphs.list())
    return window.electronAPI.invoke('across:graphs:list') as Promise<GraphSummary[]>
  },

  get: (id: string): Promise<GraphDetail | null> => {
    if (IS_WEB) return Promise.resolve(webGraphs.get(id))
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
    if (IS_WEB) return Promise.resolve(webGraphs.save(data))
    return window.electronAPI.invoke('across:graphs:save', data) as Promise<{ id: string }>
  },

  delete: (id: string): Promise<void> => {
    if (IS_WEB) { webGraphs.delete(id); return Promise.resolve() }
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

const LS_EXTENSIONS = 'across_extensions'

const webExtensions = {
  list(): ExtensionSummary[] {
    const store = lsGet<Record<string, ExtensionDetail>>(LS_EXTENSIONS, {})
    return Object.values(store)
      .map(({ worldGeneratorPrompt: _, ...s }) => s)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  },
  get(id: string): ExtensionDetail | null {
    return lsGet<Record<string, ExtensionDetail>>(LS_EXTENSIONS, {})[id] ?? null
  },
  save(data: { id?: string; name: string; description?: string; worldGeneratorPrompt?: string; status?: string }): { id: string } {
    const store = lsGet<Record<string, ExtensionDetail>>(LS_EXTENSIONS, {})
    const now = new Date().toISOString()
    const id = data.id ?? crypto.randomUUID()
    store[id] = {
      id,
      name: data.name,
      description: data.description ?? '',
      worldGeneratorPrompt: data.worldGeneratorPrompt ?? '',
      status: (data.status as 'draft' | 'published') ?? 'draft',
      createdAt: store[id]?.createdAt ?? now,
      updatedAt: now,
    }
    lsSet(LS_EXTENSIONS, store)
    return { id }
  },
  delete(id: string) {
    const store = lsGet<Record<string, ExtensionDetail>>(LS_EXTENSIONS, {})
    delete store[id]
    lsSet(LS_EXTENSIONS, store)
  },
}

export const extensionsApi = {
  list: (): Promise<ExtensionSummary[]> => {
    if (IS_WEB) return Promise.resolve(webExtensions.list())
    return window.electronAPI.invoke('across:extensions:list') as Promise<ExtensionSummary[]>
  },

  get: (id: string): Promise<ExtensionDetail | null> => {
    if (IS_WEB) return Promise.resolve(webExtensions.get(id))
    return window.electronAPI.invoke('across:extensions:get', id) as Promise<ExtensionDetail | null>
  },

  save: (data: {
    id?: string
    name: string
    description?: string
    worldGeneratorPrompt?: string
    status?: string
  }): Promise<{ id: string }> => {
    if (IS_WEB) return Promise.resolve(webExtensions.save(data))
    return window.electronAPI.invoke('across:extensions:save', data) as Promise<{ id: string }>
  },

  delete: (id: string): Promise<void> => {
    if (IS_WEB) { webExtensions.delete(id); return Promise.resolve() }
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

const LS_PROGRESS = 'across_progress'

function progressKey(studentId: string, extensionId: string) {
  return `${studentId}:${extensionId}`
}

const webProgress = {
  get(studentId: string, extensionId: string): StudentProgress | null {
    const store = lsGet<Record<string, StudentProgress>>(LS_PROGRESS, {})
    return store[progressKey(studentId, extensionId)] ?? null
  },
  save(data: {
    studentId: string
    extensionId: string
    currentGraphId?: string
    executorState: ExecutorState
    worldContext?: Record<string, unknown> | null
    totalXp: number
    conceptsLearned: string[]
    graphsCompleted: string[]
    status: string
  }): { ok: true } {
    const store = lsGet<Record<string, StudentProgress>>(LS_PROGRESS, {})
    const key = progressKey(data.studentId, data.extensionId)
    const now = new Date().toISOString()
    store[key] = {
      id: store[key]?.id ?? crypto.randomUUID(),
      studentId: data.studentId,
      extensionId: data.extensionId,
      currentGraphId: data.currentGraphId ?? null,
      executorState: data.executorState,
      worldContext: data.worldContext ?? null,
      totalXp: data.totalXp,
      conceptsLearned: data.conceptsLearned,
      graphsCompleted: data.graphsCompleted,
      status: data.status as StudentProgress['status'],
      createdAt: store[key]?.createdAt ?? now,
      updatedAt: now,
    }
    lsSet(LS_PROGRESS, store)
    return { ok: true }
  },
  reset(studentId: string, extensionId: string): { ok: true } {
    const store = lsGet<Record<string, StudentProgress>>(LS_PROGRESS, {})
    delete store[progressKey(studentId, extensionId)]
    lsSet(LS_PROGRESS, store)
    return { ok: true }
  },
}

export const progressApi = {
  get: (studentId: string, extensionId: string): Promise<StudentProgress | null> => {
    if (IS_WEB) return Promise.resolve(webProgress.get(studentId, extensionId))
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
    if (IS_WEB) return Promise.resolve(webProgress.save(data))
    return window.electronAPI.invoke('across:progress:save', data) as Promise<{ ok: true }>
  },

  reset: (studentId: string, extensionId: string): Promise<{ ok: true }> => {
    if (IS_WEB) return Promise.resolve(webProgress.reset(studentId, extensionId))
    return window.electronAPI.invoke('across:progress:reset', { studentId, extensionId }) as Promise<{ ok: true }>
  },
}
