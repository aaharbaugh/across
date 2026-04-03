import { createContext } from 'react'

export interface DeclaredVariable {
  id: string
  name: string
  type: 'boolean' | 'string' | 'number' | 'string[]'
  description: string
}

export const DeclaredVarsContext = createContext<DeclaredVariable[]>([])
