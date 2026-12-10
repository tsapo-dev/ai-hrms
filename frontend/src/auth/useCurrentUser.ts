import { useContext } from 'react'
import { CurrentUserContext } from './CurrentUserContext'

export function useCurrentUser() {
  const value = useContext(CurrentUserContext)
  if (!value) throw new Error('useCurrentUser must be used within CurrentUserProvider')
  return value
}
