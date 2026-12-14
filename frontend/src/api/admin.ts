import { api } from './client'
import type { MessageStatus, Overview, Role, Savings, Schemas, Severity, User } from './types'

export type MessageFilters = {
  days: number
  userId?: number
  status?: MessageStatus
  minSeverity?: Severity
  maskedOnly?: boolean
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== false) q.set(k, String(v))
  return q.toString()
}

export const adminApi = {
  overview: (days: number) => api<Overview>(`/admin/analytics/overview?days=${days}`),
  usage: (days: number) => api<Schemas['UserUsageList']>(`/admin/analytics/users?days=${days}`),
  savings: (days: number) => api<Savings>(`/admin/analytics/savings?days=${days}`),
  messages: (f: MessageFilters, offset: number, limit: number) =>
    api<Schemas['AdminMessageList']>(`/admin/messages?${query({
      days: f.days, user_id: f.userId, status: f.status, min_severity: f.minSeverity, masked_only: f.maskedOnly, offset, limit,
    })}`),

  users: () => api<Schemas['UserListResponse']>('/admin/users'),
  createUser: (body: { email: string; full_name: string; role: Role }) =>
    api<Schemas['UserCreatedResponse']>('/admin/users', { body }),
  updateUser: (id: number, body: { full_name?: string; role?: Role; is_active?: boolean }) =>
    api<User>(`/admin/users/${id}`, { method: 'PATCH', body }),
  resetPassword: (id: number) => api<Schemas['PasswordResetResponse']>(`/admin/users/${id}/reset-password`, { method: 'POST' }),
}
