// The only file that calls fetch. Everything else uses api() or the typed functions built on it.
import type { Schemas } from './types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string // the backend's short code, e.g. "slow_down", "not_logged_in"
  readonly retryAfter?: number // seconds, sent with 429
  readonly details?: { field: string; problem: string }[] // which fields were wrong (422)

  constructor(status: number, code: string, message: string, retryAfter?: number,
    details?: { field: string; problem: string }[]) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
    this.details = details
  }
}

type Options = { method?: string; body?: object | URLSearchParams; signal?: AbortSignal }

// The access token lives only in this variable: never in localStorage, where any script could read it.
// The refresh token is in an HttpOnly cookie that JavaScript can't read at all.
let accessToken: string | null = null
let refreshing: Promise<boolean> | null = null
let sessionExpired = () => {}

export const setAccessToken = (token: string | null) => { accessToken = token }
export const hasAccessToken = () => accessToken !== null
export const onSessionExpired = (handler: () => void) => { sessionExpired = handler }

export async function api<T>(path: string, options: Options = {}, retry = true): Promise<T> {
  const { body, signal } = options
  const method = options.method ?? (body ? 'POST' : 'GET')
  const headers: Record<string, string> = {}
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  let payload: BodyInit | undefined
  if (body instanceof URLSearchParams) {
    payload = body // a form (login); fetch sets the content type
  } else if (body) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const sentToken = accessToken !== null
  const res = await fetch(`/api${path}`, { method, headers, body: payload, signal, credentials: 'same-origin' })

  // An expired access token: get a new one once, then repeat the request. A 401 without a token
  // (wrong password, not signed in) is a real answer and goes straight to the caller.
  if (res.status === 401 && sentToken && retry) {
    if (await refreshSession()) return api<T>(path, options, false)
    sessionExpired()
  }
  if (res.status === 204) return undefined as T

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code ?? 'error',
      data?.error?.message ?? 'Something went wrong. Please try again.',
      Number(res.headers.get('Retry-After')) || undefined,
      data?.error?.details,
    )
  }
  return data as T
}

// Swap the refresh cookie for a new access token. Several requests failing at once share one call.
export function refreshSession(): Promise<boolean> {
  refreshing ??= oneTabAtATime(async () => {
    const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    accessToken = res.ok ? ((await res.json()) as Schemas['TokenResponse']).access_token : null
    return res.ok
  }).finally(() => { refreshing = null })
  return refreshing
}

// Each refresh cookie works once; sending one twice logs the user out everywhere (theft protection).
// Two open tabs refreshing at the same moment would do exactly that, so tabs take turns: the second
// tab waits, then sends the new cookie the first tab received.
function oneTabAtATime<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('ai-dome-refresh', task) : task()
}
