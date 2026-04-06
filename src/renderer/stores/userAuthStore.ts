import { create } from 'zustand'

export interface AuthUser {
  id: string
  username: string
  displayName: string
  createdAt?: string
}

interface UserAuthState {
  user: AuthUser | null
  loading: boolean
  // Actions
  setUser: (user: AuthUser | null) => void
  setLoading: (loading: boolean) => void
  login: (username: string, password: string) => Promise<void>
  register: (username: string, password: string, displayName?: string) => Promise<void>
  logout: () => Promise<void>
  restore: () => Promise<void>
}

// ─── Platform detection ────────────────────────────────────────────────────────

const IS_WEB = import.meta.env.VITE_PLATFORM === 'web' || !window.electronAPI

// ─── Web auth (localStorage + Web Crypto SHA-256) ─────────────────────────────

const LS_USERS = 'across_users'
const LS_CURRENT = 'across_current_user_id'

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

interface StoredUser {
  id: string
  username: string
  displayName: string
  salt: string
  hash: string
  createdAt: string
}

function loadUsers(): Record<string, StoredUser> {
  try { return JSON.parse(localStorage.getItem(LS_USERS) ?? '{}') } catch { return {} }
}

function saveUsers(users: Record<string, StoredUser>) {
  localStorage.setItem(LS_USERS, JSON.stringify(users))
}

function toAuthUser(r: StoredUser): AuthUser {
  return { id: r.id, username: r.username, displayName: r.displayName, createdAt: r.createdAt }
}

const webAuth = {
  async register(username: string, password: string, displayName?: string): Promise<AuthUser> {
    if (!username?.trim() || !password) throw new Error('Username and password are required')
    const key = username.trim().toLowerCase()
    const users = loadUsers()
    if (users[key]) throw new Error('Username already taken')

    const salt = crypto.randomUUID()
    const hash = await sha256hex(salt + password)
    const record: StoredUser = {
      id: crypto.randomUUID(),
      username: key,
      displayName: displayName?.trim() || username.trim(),
      salt,
      hash,
      createdAt: new Date().toISOString(),
    }
    users[key] = record
    saveUsers(users)
    localStorage.setItem(LS_CURRENT, record.id)
    return toAuthUser(record)
  },

  async login(username: string, password: string): Promise<AuthUser> {
    if (!username?.trim() || !password) throw new Error('Username and password are required')
    const key = username.trim().toLowerCase()
    const users = loadUsers()
    const record = users[key]
    if (!record) throw new Error('Invalid username or password')
    const hash = await sha256hex(record.salt + password)
    if (hash !== record.hash) throw new Error('Invalid username or password')
    localStorage.setItem(LS_CURRENT, record.id)
    return toAuthUser(record)
  },

  async logout(): Promise<void> {
    localStorage.removeItem(LS_CURRENT)
  },

  async current(): Promise<AuthUser | null> {
    const currentId = localStorage.getItem(LS_CURRENT)
    if (!currentId) return null
    const users = loadUsers()
    const record = Object.values(users).find(u => u.id === currentId)
    return record ? toAuthUser(record) : null
  },
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useUserAuthStore = create<UserAuthState>((set) => ({
  user: null,
  loading: true,

  setUser: (user) => set({ user }),
  setLoading: (loading) => set({ loading }),

  login: async (username, password) => {
    const user = IS_WEB
      ? await webAuth.login(username, password)
      : await window.electronAPI.invoke('auth:login', { username, password }) as AuthUser
    set({ user })
  },

  register: async (username, password, displayName) => {
    const user = IS_WEB
      ? await webAuth.register(username, password, displayName)
      : await window.electronAPI.invoke('auth:register', { username, password, displayName }) as AuthUser
    set({ user })
  },

  logout: async () => {
    if (IS_WEB) await webAuth.logout()
    else await window.electronAPI.invoke('auth:logout')
    set({ user: null })
  },

  restore: async () => {
    try {
      const user = IS_WEB
        ? await webAuth.current()
        : await window.electronAPI.invoke('auth:current') as AuthUser | null
      set({ user, loading: false })
    } catch {
      set({ user: null, loading: false })
    }
  },
}))
