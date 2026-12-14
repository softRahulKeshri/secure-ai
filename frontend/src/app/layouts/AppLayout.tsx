// F2: a plain header. F4 replaces it with the chat sidebar, F5 adds the admin sidebar.
import { Body1, Button, makeStyles, tokens } from '@fluentui/react-components'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { Brand } from '../../shared/components/Brand'

const useStyles = makeStyles({
  header: {
    display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL,
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXXL}`,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  spacer: { flex: 1 },
  main: { padding: tokens.spacingHorizontalXXL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
})

export function AppLayout() {
  const s = useStyles()
  const { user, signOut } = useAuth()
  return (
    <>
      <header className={s.header}>
        <Brand />
        <NavLink to="/chat">Chat</NavLink>
        {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        <span className={s.spacer} />
        <Body1>{user?.full_name}</Body1>
        <NavLink to="/change-password">Change password</NavLink>
        <Button onClick={() => signOut()}>Sign out</Button>
      </header>
      <main className={s.main}><Outlet /></main>
    </>
  )
}
