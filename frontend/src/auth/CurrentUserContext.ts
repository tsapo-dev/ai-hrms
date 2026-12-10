import { createContext } from 'react'
import type { CurrentUserState } from './CurrentUserController'

export interface CurrentUserContextValue {
  state: CurrentUserState
  reload: () => void
}

export const CurrentUserContext = createContext<CurrentUserContextValue | null>(null)
