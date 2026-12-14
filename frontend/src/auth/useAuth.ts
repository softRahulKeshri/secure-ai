import { createContext, useContext } from 'react'
import type { User } from '../api/types'

export type Auth = {
  user: User | null
  loading: boolean // true only while the page first checks for a session
  signIn: (email: string, password: string) => Promise<User>
  signUp: (body: { email: string; code: string; full_name: string; password: string }) => Promise<User>
  changePassword: (current: string, next: string) => Promise<User>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>')
  return auth
}
