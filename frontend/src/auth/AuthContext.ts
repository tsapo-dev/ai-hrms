import { createContext } from 'react'
import type { User } from '@supabase/supabase-js'
import type { AuthSnapshot } from './AuthSessionController'

export interface AuthContextValue extends AuthSnapshot {
  configured: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<string | null>
  user: User | null
}

export const AuthContext = createContext<AuthContextValue | null>(null)
