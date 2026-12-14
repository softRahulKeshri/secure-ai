import { api } from './client'
import type { Schemas, Token, User } from './types'

export const authApi = {
  // The backend's login is a form with "username" (our email) and "password"
  login: (email: string, password: string) =>
    api<Token>('/auth/login', { body: new URLSearchParams({ username: email, password }) }),
  me: () => api<User>('/auth/me'),
  logout: () => api<void>('/auth/logout', { method: 'POST' }),

  // Sign-up: step 1 emails a code (same reply whether or not the email is invited), step 2 creates the account
  requestCode: (email: string) => api<Schemas['SignupCodeResponse']>('/auth/signup/request-code', { body: { email } }),
  verify: (body: Schemas['SignupVerifyRequest']) => api<Token>('/auth/signup/verify', { body }),

  // Logs the user out everywhere, this browser included
  changePassword: (current_password: string, new_password: string) =>
    api<void>('/auth/change-password', { body: { current_password, new_password } }),
}
