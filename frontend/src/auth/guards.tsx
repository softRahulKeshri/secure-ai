import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { FullPageSpinner } from '../shared/components/FullPageSpinner'
import { useAuth } from './useAuth'

// Guards only decide which screen to show. The backend checks every request on its own.
export function RequireAuth({ role, children }: { role?: 'admin'; children?: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageSpinner />
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname + location.search }} />
  if (user.must_change_password && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }
  if (role === 'admin' && user.role !== 'admin') return <Navigate to="/chat" replace />
  return children ?? <Outlet />
}

// Sign-in and sign-up pages: someone already signed in goes back where they came from.
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageSpinner />
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/chat'} replace />
  return children
}
