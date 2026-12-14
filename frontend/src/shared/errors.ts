import { ApiError } from '../api/client'

// One sentence for any failed request, in the interface's voice.
export function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return "Can't reach AI Dome. Check your connection and try again." // fetch itself failed
}

// The backend's per-field problems (422) as { field: message }, to show under each input.
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {}
  return Object.fromEntries((error.details ?? []).map((d) => [d.field, d.problem]))
}
