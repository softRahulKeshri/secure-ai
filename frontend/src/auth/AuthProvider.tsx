import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, type ReactNode } from 'react'
import { authApi } from '../api/auth'
import { hasAccessToken, onSessionExpired, refreshSession, setAccessToken } from '../api/client'
import type { Token, User } from '../api/types'
import { AuthContext, type Auth } from './useAuth'

const ME = ['me'] as const

// On page load the access token is gone (it was only in memory), but the cookie may still be valid:
// trade it for a token, then ask who we are. No cookie or an expired one means "signed out".
async function loadUser(): Promise<User | null> {
  if (!hasAccessToken() && !(await refreshSession())) return null
  return authApi.me()
}

// Signed out: drop the token and every cached answer, so the next person sees none of it.
// "me" is set to null rather than removed, because the screens are watching it.
// Signed in (login, sign-up or new password): keep the token in memory and load who we are.
async function start(queryClient: QueryClient, token: Token): Promise<User> {
  setAccessToken(token.access_token)
  const user = await authApi.me()
  queryClient.setQueryData(ME, user)
  return user
}

function forget(queryClient: QueryClient) {
  setAccessToken(null)
  queryClient.setQueryData(ME, null)
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME[0] })
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const me = useQuery({ queryKey: ME, queryFn: loadUser, staleTime: Infinity, retry: false })

  useEffect(() => {
    // The refresh cookie ran out mid-session: the guards see "no user" and send them to sign in
    onSessionExpired(() => forget(queryClient))
  }, [queryClient])

  const auth = useMemo<Auth>(() => ({
    user: me.data ?? null,
    loading: me.isPending,
    signIn: async (email, password) => start(queryClient, await authApi.login(email, password)),
    signUp: async (body) => start(queryClient, await authApi.verify(body)),
    changePassword: async (current, next) => {
      const email = me.data?.email ?? ''
      await authApi.changePassword(current, next)
      // The backend just ended every session, this one too. Sign straight back in with the new
      // password, so the person carries on instead of seeing the sign-in page again.
      setAccessToken(null)
      try {
        return await start(queryClient, await authApi.login(email, next))
      } catch (error) {
        forget(queryClient) // the password did change; the sign-in page takes it from here
        throw error
      }
    },
    signOut: async () => {
      try {
        await authApi.logout()
      } finally {
        forget(queryClient)
      }
    },
  }), [me.data, me.isPending, queryClient])

  return <AuthContext value={auth}>{children}</AuthContext>
}
