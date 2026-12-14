import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { RedirectIfSignedIn, RequireAuth } from '../auth/guards'
import ChangePasswordPage from '../features/account/ChangePasswordPage'
import ChatPage from '../features/chat/ChatPage'
import SignInPage from '../features/signin/SignInPage'
import SignUpPage from '../features/signup/SignUpPage'
import { AppLayout } from './layouts/AppLayout'
import NotFoundPage from './NotFoundPage'

// A page that loads on first visit: its default export becomes the route's component
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default })

// Every URL of the app in one place
export const router = createBrowserRouter([
  { path: '/signin', element: <RedirectIfSignedIn><SignInPage /></RedirectIfSignedIn> },
  { path: '/signup', element: <RedirectIfSignedIn><SignUpPage /></RedirectIfSignedIn> },
  { path: '/change-password', element: <RequireAuth><ChangePasswordPage /></RequireAuth> },
  {
    element: <RequireAuth />,
    children: [{
      element: <AppLayout />,
      children: [
        { path: '/', element: <Navigate to="/chat" replace /> },
        { path: '/chat/:conversationId?', element: <ChatPage /> },
        {
          // Admin pages load only when an admin opens one, so employees never download the charts
          path: '/admin',
          element: <RequireAuth role="admin" />,
          children: [
            { index: true, lazy: page(() => import('../features/admin/OverviewPage')) },
            { path: 'people', lazy: page(() => import('../features/admin/PeoplePage')) },
            { path: 'messages', lazy: page(() => import('../features/admin/MessageLogPage')) },
            { path: 'savings', lazy: page(() => import('../features/admin/SavingsPage')) },
            { path: 'employees', lazy: page(() => import('../features/admin/EmployeesPage')) },
          ],
        },
      ],
    }],
  },
  { path: '*', element: <NotFoundPage /> },
])
