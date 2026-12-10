import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthSessionController } from './AuthSessionController'
import { supabase, isSupabaseConfigured } from '../services/supabase'
import { AuthContext, type AuthContextValue } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const controller = useMemo(() => new AuthSessionController(supabase), [])
  const [snapshot, setSnapshot] = useState(controller.getSnapshot)

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSnapshot)
    controller.start()
    return () => {
      unsubscribe()
      controller.stop()
    }
  }, [controller])

  const value = useMemo<AuthContextValue>(() => ({
    ...snapshot,
    configured: isSupabaseConfigured,
    signIn: (email, password) => controller.signIn(email, password),
    signOut: () => controller.signOut(),
  }), [controller, snapshot])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
