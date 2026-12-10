import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './useAuth'
import { CurrentUserController } from './CurrentUserController'
import { CurrentUserContext } from './CurrentUserContext'
import { loadCurrentUser } from '../services/currentUser'

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const { loading: authLoading, session, user } = useAuth()
  const controller = useMemo(() => new CurrentUserController(loadCurrentUser), [])
  const [state, setState] = useState(controller.getSnapshot)
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState)
    return () => {
      unsubscribe()
      controller.invalidate()
    }
  }, [controller])

  useEffect(() => {
    void controller.loadForUser(user?.id ?? null, authLoading)
  }, [authLoading, controller, reloadCount, session, user?.id])

  const reload = useCallback(() => setReloadCount((count) => count + 1), [])
  const value = useMemo(() => ({ state, reload }), [reload, state])
  return <CurrentUserContext.Provider value={value}>{children}</CurrentUserContext.Provider>
}
