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

export const useUserAuthStore = create<UserAuthState>((set) => ({
  user: null,
  loading: true,

  setUser: (user) => set({ user }),
  setLoading: (loading) => set({ loading }),

  login: async (username, password) => {
    const user = await window.electronAPI.invoke('auth:login', { username, password }) as AuthUser
    set({ user })
  },

  register: async (username, password, displayName) => {
    const user = await window.electronAPI.invoke('auth:register', { username, password, displayName }) as AuthUser
    set({ user })
  },

  logout: async () => {
    await window.electronAPI.invoke('auth:logout')
    set({ user: null })
  },

  restore: async () => {
    try {
      const user = await window.electronAPI.invoke('auth:current') as AuthUser | null
      set({ user, loading: false })
    } catch {
      set({ user: null, loading: false })
    }
  },
}))
