import { createBrowserRouter, Navigate } from 'react-router'
import { RedirectIfSignedIn, RequireAuth } from '../auth/guards'
import ChangePasswordPage from '../features/account/ChangePasswordPage'
import OverviewPage from '../features/admin/OverviewPage'
import ChatPage from '../features/chat/ChatPage'
import SignInPage from '../features/signin/SignInPage'
import SignUpPage from '../features/signup/SignUpPage'
import { AppLayout } from './layouts/AppLayout'
import NotFoundPage from './NotFoundPage'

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
        { path: '/admin', element: <RequireAuth role="admin"><OverviewPage /></RequireAuth> },
      ],
    }],
  },
  { path: '*', element: <NotFoundPage /> },
])
