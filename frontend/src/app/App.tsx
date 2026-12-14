import { FluentProvider, makeStaticStyles, webLightTheme } from '@fluentui/react-components'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { ApiError } from '../api/client'
import { AuthProvider } from '../auth/AuthProvider'
import { router } from './routes'

const useGlobalStyles = makeStaticStyles({
  body: { margin: 0 },
  // The theme background fills the screen. Set here, not as a className on FluentProvider:
  // Fluent copies that className onto every popup layer, which would then cover the page.
  '#root > .fui-FluentProvider': { minHeight: '100vh' },
  // Plain CSS transitions stop when someone asked their system for less motion. Fluent's motion
  // components, spinner and skeleton already handle this themselves.
  '@media (prefers-reduced-motion: reduce)': {
    '*, *::before, *::after': { transitionDuration: '1ms !important', scrollBehavior: 'auto !important' },
  },
})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry network blips and server errors, never "not allowed" or "not found" answers
      retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status < 500),
      refetchOnWindowFocus: false,
    },
  },
})

export function App() {
  useGlobalStyles()
  return (
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </FluentProvider>
  )
}
