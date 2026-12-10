import assert from 'node:assert/strict'
import test from 'node:test'
import { AuthSessionController } from '../src/auth/AuthSessionController.ts'
import { CurrentUserController } from '../src/auth/CurrentUserController.ts'
import { getPostLoginPath, getProtectedRouteDecision } from '../src/auth/routeAccess.ts'
import { createApiClient, getHealth, ApiRequestError } from '../src/services/api.ts'
import { hasRoleCode, hasScopeType, loadCurrentUser } from '../src/services/currentUser.ts'

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

function mockAuthClient({ getSession = async () => ({ data: { session: null }, error: null }) } = {}) {
  let listener = () => {}
  let signedOut = false
  return {
    auth: {
      onAuthStateChange(callback) {
        listener = callback
        return { data: { subscription: { unsubscribe() {} } } }
      },
      getSession,
      async signInWithPassword() {
        return { data: { session: null }, error: null }
      },
      async signOut() {
        signedOut = true
        listener('SIGNED_OUT', null)
        return { error: null }
      },
      emit(event, session) { listener(event, session) },
      wasSignedOut() { return signedOut },
    },
  }
}

const session = {
  access_token: 'test-user-access-token',
  user: { id: 'user-1', email: 'person@example.test' },
}

test('session restoration stays loading until the persisted session resolves', async () => {
  const pending = deferred()
  const client = mockAuthClient({ getSession: () => pending.promise })
  const controller = new AuthSessionController(client)
  controller.start()

  assert.equal(controller.getSnapshot().loading, true)
  pending.resolve({ data: { session }, error: null })
  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(controller.getSnapshot().loading, false)
  assert.equal(controller.getSnapshot().user.email, 'person@example.test')
})

test('auth state monitoring updates the active user and sign-out clears it', async () => {
  const client = mockAuthClient()
  const controller = new AuthSessionController(client)
  controller.start()
  await new Promise((resolve) => setImmediate(resolve))
  client.auth.emit('SIGNED_IN', session)
  assert.equal(controller.getSnapshot().user.id, 'user-1')

  assert.equal(await controller.signOut(), null)
  assert.equal(client.auth.wasSignedOut(), true)
  assert.equal(controller.getSnapshot().user, null)
  controller.stop()
})

test('sign-in success updates the session and failed sign-in returns a safe message', async () => {
  const client = mockAuthClient()
  client.auth.signInWithPassword = async () => ({ data: { session }, error: null })
  const controller = new AuthSessionController(client)
  assert.equal(await controller.signIn('person@example.test', 'password'), null)
  assert.equal(controller.getSnapshot().user.id, 'user-1')

  client.auth.signInWithPassword = async () => ({
    data: { session: null },
    error: { message: 'Invalid login credentials' },
  })
  assert.equal(await controller.signIn('person@example.test', 'wrong'), 'The email or password is incorrect.')
})

test('protected-route decisions wait, allow authenticated users, and redirect signed-out users', () => {
  assert.deepEqual(getProtectedRouteDecision(true, false, '/employees?active=1'), { kind: 'loading' })
  assert.deepEqual(getProtectedRouteDecision(false, true, '/employees'), { kind: 'allow' })
  assert.deepEqual(getProtectedRouteDecision(false, false, '/employees?active=1'), {
    kind: 'redirect',
    destination: '/employees?active=1',
  })
})

test('post-login redirect preserves the requested route and rejects external destinations', () => {
  assert.equal(getPostLoginPath({ from: { pathname: '/employees/abc', search: '?tab=jobs', hash: '#history' } }), '/employees/abc?tab=jobs#history')
  assert.equal(getPostLoginPath({ from: { pathname: '//outside.example' } }), '/dashboard')
  assert.equal(getPostLoginPath(null), '/dashboard')
})

test('protected API requests attach the caller access token', async () => {
  let captured
  const request = createApiClient({
    baseUrl: '/api/v1',
    getAccessToken: async () => 'caller-token',
    clearSession: async () => {},
    fetcher: async (url, init) => {
      captured = { url, init }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    },
  })

  assert.deepEqual(await request('users/me'), { ok: true })
  assert.equal(captured.url, '/api/v1/users/me')
  assert.equal(new Headers(captured.init.headers).get('Authorization'), 'Bearer caller-token')
})

test('protected requests fail without a session and do not make an unauthenticated request', async () => {
  let fetchCalled = false
  const request = createApiClient({
    baseUrl: '/api/v1',
    getAccessToken: async () => null,
    clearSession: async () => {},
    fetcher: async () => { fetchCalled = true; return new Response(null, { status: 200 }) },
  })

  await assert.rejects(request('users/me'), (error) => error instanceof ApiRequestError && error.status === 401)
  assert.equal(fetchCalled, false)
})

test('API 401 clears the local session while 403 does not', async () => {
  let clears = 0
  const makeRequest = (status) => createApiClient({
    baseUrl: '/api/v1',
    getAccessToken: async () => 'caller-token',
    clearSession: async () => { clears += 1 },
    fetcher: async () => new Response(JSON.stringify({ error: { code: 'denied', message: 'Denied' } }), { status }),
  })

  await assert.rejects(makeRequest(401)('protected'), (error) => error.status === 401 && error.code === 'denied')
  assert.equal(clears, 1)
  await assert.rejects(makeRequest(403)('protected'), (error) => error.status === 403)
  assert.equal(clears, 1)
})

test('public health request sends no bearer token and accepts the backend contract', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url, init }
    return new Response(JSON.stringify({ status: 'healthy', application: 'AI-HRMS' }), { status: 200 })
  }
  try {
    assert.deepEqual(await getHealth(), { status: 'healthy', application: 'AI-HRMS' })
    assert.equal(captured.url, '/api/v1/health')
    assert.equal(new Headers(captured.init.headers).has('Authorization'), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

const account = {
  id: '11111111-1111-4111-8111-111111111111',
  profile_id: null,
  account_status: 'active',
  last_login_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: null,
}

const roleRows = [
  { id: '22222222-2222-4222-8222-222222222222', role_code: 'returned-role-a', role_name: 'Role A', assigned_at: '2026-01-01T00:00:00Z' },
  { id: '33333333-3333-4333-8333-333333333333', role_code: 'returned-role-b', role_name: 'Role B', assigned_at: '2026-01-02T00:00:00Z' },
]

const scopeRows = [
  { id: '44444444-4444-4444-8444-444444444444', scope_type: 'cluster', cluster_id: '55555555-5555-4555-8555-555555555555', sbu_id: null, department_id: null, assigned_at: '2026-01-01T00:00:00Z' },
  { id: '66666666-6666-4666-8666-666666666666', scope_type: 'department', cluster_id: null, sbu_id: '77777777-7777-4777-8777-777777777777', department_id: '88888888-8888-4888-8888-888888888888', assigned_at: '2026-01-02T00:00:00Z' },
]

test('current-user loader requests the three confirmed endpoints and keeps a missing profile null', async () => {
  const requested = []
  const responses = {
    'users/me': account,
    'users/me/roles': roleRows,
    'users/me/scopes': scopeRows,
  }
  const data = await loadCurrentUser(async (path) => {
    requested.push(path)
    return responses[path]
  })

  assert.deepEqual(requested.sort(), ['users/me', 'users/me/roles', 'users/me/scopes'])
  assert.equal(data.applicationUser.profile_id, null)
  assert.equal(data.applicationUser.account_status, 'active')
  assert.equal(data.roles.length, 2)
  assert.equal(data.roles[0].role_code, 'returned-role-a')
  assert.equal(data.roles[0].role_name, 'Role A')
  assert.equal(data.scopes.length, 2)
  assert.equal(data.scopes[0].scope_type, 'cluster')
})

test('an active user with no roles and no scopes keeps explicit empty assignments', async () => {
  const data = await loadCurrentUser(async (path) => ({
    'users/me': account,
    'users/me/roles': [],
    'users/me/scopes': [],
  })[path])
  assert.deepEqual(data.roles, [])
  assert.deepEqual(data.scopes, [])
})

test('malformed current-user responses fail rather than becoming empty permissions', async () => {
  await assert.rejects(loadCurrentUser(async () => ({ ...account, id: 'not-a-uuid' })), /expected API contract/)
  await assert.rejects(loadCurrentUser(async (path) => path === 'users/me' ? account : {}), /role response/)
})

test('current-user controller distinguishes 401, 403 and temporary backend failures', async () => {
  const unauthorised = new CurrentUserController(async () => { throw new ApiRequestError(401, 'unauthorized') })
  await unauthorised.loadForUser('auth-id', false)
  assert.equal(unauthorised.getSnapshot().status, 'unauthorized')

  const forbidden = new CurrentUserController(async () => { throw new ApiRequestError(403, 'forbidden') })
  await forbidden.loadForUser('auth-id', false)
  assert.equal(forbidden.getSnapshot().status, 'forbidden')
  assert.match(forbidden.getSnapshot().message, /cannot distinguish/)

  const unavailable = new CurrentUserController(async () => { throw new Error('network unavailable') })
  await unavailable.loadForUser('auth-id', false)
  assert.equal(unavailable.getSnapshot().status, 'unavailable')
})

test('current-user controller refreshes on identity change and clears on logout', async () => {
  let loads = 0
  const controller = new CurrentUserController(async () => {
    loads += 1
    return { applicationUser: { ...account, id: `${loads}`.padStart(8, '0') + '-1111-4111-8111-111111111111' }, roles: [], scopes: [] }
  })
  await controller.loadForUser('supabase-a', false)
  assert.equal(controller.getSnapshot().status, 'ready')
  assert.equal(controller.getSnapshot().authUserId, 'supabase-a')
  await controller.loadForUser('supabase-b', false)
  assert.equal(controller.getSnapshot().authUserId, 'supabase-b')
  assert.equal(loads, 2)
  await controller.loadForUser(null, false)
  assert.deepEqual(controller.getSnapshot(), { status: 'idle' })
})

test('permission helpers compare only API-returned role codes and scope types', () => {
  assert.equal(hasRoleCode(roleRows, 'returned-role-a'), true)
  assert.equal(hasRoleCode(roleRows, 'not-returned'), false)
  assert.equal(hasScopeType(scopeRows, 'department'), true)
  assert.equal(hasScopeType(scopeRows, 'company'), false)
})
