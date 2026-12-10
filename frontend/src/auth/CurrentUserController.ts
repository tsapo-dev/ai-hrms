import type { CurrentUserData } from '../services/currentUser'

export type CurrentUserState =
  | { status: 'idle' }
  | { status: 'loading'; authUserId: string | null }
  | { status: 'ready'; authUserId: string; data: CurrentUserData }
  | { status: 'forbidden'; authUserId: string; message: string }
  | { status: 'unauthorized'; authUserId: string; message: string }
  | { status: 'unavailable'; authUserId: string; message: string }
  | { status: 'error'; authUserId: string; message: string }

type CurrentUserLoader = () => Promise<CurrentUserData>

function httpStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) return null
  return typeof error.status === 'number' ? error.status : null
}

function failureState(authUserId: string, error: unknown): CurrentUserState {
  const status = httpStatus(error)
  if (status === 401) {
    return {
      status: 'unauthorized',
      authUserId,
      message: 'Your sign-in session is no longer valid. Sign in again to continue.',
    }
  }
  if (status === 403) {
    return {
      status: 'forbidden',
      authUserId,
      message: 'The backend did not find an active AI-HRMS application account for this sign-in. It cannot distinguish an unprovisioned account from an inactive one. Contact an administrator.',
    }
  }
  if (status === null || status >= 500) {
    return {
      status: 'unavailable',
      authUserId,
      message: 'Current-user access could not be loaded because the backend is unavailable. Retry to continue.',
    }
  }
  return {
    status: 'error',
    authUserId,
    message: 'Current-user information could not be loaded. Retry or contact an administrator.',
  }
}

export class CurrentUserController {
  private state: CurrentUserState = { status: 'idle' }
  private readonly listeners = new Set<(state: CurrentUserState) => void>()
  private generation = 0
  private readonly load: CurrentUserLoader

  constructor(load: CurrentUserLoader) {
    this.load = load
  }

  getSnapshot = (): CurrentUserState => this.state

  subscribe = (listener: (state: CurrentUserState) => void): (() => void) => {
    this.listeners.add(listener)
    listener(this.state)
    return () => this.listeners.delete(listener)
  }

  async loadForUser(authUserId: string | null, authLoading: boolean): Promise<void> {
    const generation = ++this.generation
    if (authLoading) {
      this.update({ status: 'loading', authUserId })
      return
    }
    if (!authUserId) {
      this.update({ status: 'idle' })
      return
    }

    this.update({ status: 'loading', authUserId })
    try {
      const data = await this.load()
      if (generation === this.generation) this.update({ status: 'ready', authUserId, data })
    } catch (error) {
      if (generation === this.generation) this.update(failureState(authUserId, error))
    }
  }

  invalidate(): void {
    this.generation += 1
    this.update({ status: 'idle' })
  }

  private update(state: CurrentUserState): void {
    this.state = state
    for (const listener of this.listeners) listener(state)
  }
}
