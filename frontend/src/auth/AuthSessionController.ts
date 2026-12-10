import type { Session, SupabaseClient, User } from '@supabase/supabase-js'

export interface AuthSnapshot {
  loading: boolean
  session: Session | null
  user: User | null
}

function friendlySignInError(message: string): string {
  if (message.toLowerCase().includes('invalid login credentials')) {
    return 'The email or password is incorrect.'
  }
  return 'Sign-in is temporarily unavailable. Please try again.'
}

export class AuthSessionController {
  private snapshot: AuthSnapshot = { loading: true, session: null, user: null }
  private readonly listeners = new Set<(snapshot: AuthSnapshot) => void>()
  private subscription: { unsubscribe: () => void } | null = null
  private generation = 0
  private authEventRevision = 0
  private readonly client: SupabaseClient | null

  constructor(client: SupabaseClient | null) {
    this.client = client
  }

  getSnapshot = (): AuthSnapshot => this.snapshot

  subscribe = (listener: (snapshot: AuthSnapshot) => void): (() => void) => {
    this.listeners.add(listener)
    listener(this.snapshot)
    return () => this.listeners.delete(listener)
  }

  start(): void {
    const generation = ++this.generation
    if (!this.client) {
      this.update({ loading: false, session: null, user: null })
      return
    }

    this.update({ ...this.snapshot, loading: true })
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      if (generation !== this.generation) return
      this.authEventRevision += 1
      this.updateFromSession(session, false)
    })
    this.subscription = data.subscription
    const revisionAtRestoreStart = this.authEventRevision

    void this.client.auth.getSession().then(({ data: result, error }) => {
      if (generation !== this.generation) return
      if (this.authEventRevision === revisionAtRestoreStart) {
        this.updateFromSession(error ? null : result.session, false)
      }
      this.update({ ...this.snapshot, loading: false })
    }).catch(() => {
      if (generation !== this.generation) return
      if (this.authEventRevision === revisionAtRestoreStart) {
        this.updateFromSession(null, false)
      }
      this.update({ ...this.snapshot, loading: false })
    })
  }

  stop(): void {
    this.generation += 1
    this.subscription?.unsubscribe()
    this.subscription = null
  }

  async signIn(email: string, password: string): Promise<string | null> {
    if (!this.client) return 'Authentication is not configured for this application.'

    const { data, error } = await this.client.auth.signInWithPassword({ email, password })
    if (error) return friendlySignInError(error.message)
    this.updateFromSession(data.session, false)
    return null
  }

  async signOut(): Promise<string | null> {
    if (!this.client) return null

    const { error } = await this.client.auth.signOut({ scope: 'local' })
    if (error) return 'Sign-out failed. Please try again.'
    this.updateFromSession(null, false)
    return null
  }

  private updateFromSession(session: Session | null, loading: boolean): void {
    this.update({ loading, session, user: session?.user ?? null })
  }

  private update(snapshot: AuthSnapshot): void {
    this.snapshot = snapshot
    for (const listener of this.listeners) listener(snapshot)
  }
}
