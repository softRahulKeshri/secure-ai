import { FluentProvider, makeStaticStyles, makeStyles, webLightTheme } from '@fluentui/react-components'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { ApiError } from '../api/client'
import { AuthProvider } from '../auth/AuthProvider'
import { router } from './routes'

const useGlobalStyles = makeStaticStyles({ body: { margin: 0 } })
const useStyles = makeStyles({ root: { minHeight: '100vh' } }) // the theme background fills the screen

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
  const s = useStyles()
  return (
    <FluentProvider theme={webLightTheme} className={s.root}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </FluentProvider>
  )
}
