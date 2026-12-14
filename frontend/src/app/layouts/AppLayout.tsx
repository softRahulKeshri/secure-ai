// The signed-in frame: side navigation on the left, the page on the right.
// Wide screens keep the navigation open; narrow screens (< 900px) open it over the page with ☰.
import {
  Avatar, Button, makeStyles, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, NavDivider, NavDrawer,
  NavDrawerFooter, NavDrawerHeader, NavItem, Text, Toaster, tokens,
} from '@fluentui/react-components'
import { DataBarVertical20Regular, Key20Regular, MoreHorizontal20Regular, SignOut20Regular } from '@fluentui/react-icons'
import { useMemo, useState, type MouseEvent } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AdminNav } from '../../features/admin/components/AdminNav'
import { ChatNav } from '../../features/chat/components/ChatNav'
import { Brand } from '../../shared/components/Brand'
import { useMediaQuery } from '../../shared/hooks/useMediaQuery'
import { NavContext, TOASTER_ID } from '../../shared/layout/navContext'

const useStyles = makeStyles({
  root: { display: 'flex', height: '100vh', backgroundColor: tokens.colorNeutralBackground1 },
  drawer: { width: '272px' },
  brand: { padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalS} ${tokens.spacingVerticalXS}` },
  me: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, padding: tokens.spacingHorizontalS, width: '100%', boxSizing: 'border-box' },
  who: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' },
  role: { color: tokens.colorNeutralForeground3 },
  main: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' },
})

export function AppLayout() {
  const s = useStyles()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const narrow = useMediaQuery('(max-width: 899px)')
  const [open, setOpen] = useState(false)
  const nav = useMemo(() => ({ narrow, openNav: () => setOpen(true), closeNav: () => setOpen(false) }), [narrow])
  const inAdmin = pathname.startsWith('/admin')
  // /admin/messages → "messages", /admin → "overview", /chat/12 → "12"
  const selected = inAdmin ? pathname.split('/')[2] || 'overview' : pathname.split('/')[2] ?? ''

  const go = (to: string) => (e: MouseEvent) => {
    e.preventDefault()
    navigate(to)
    setOpen(false)
  }

  return (
    <NavContext value={nav}>
      <div className={s.root}>
        <NavDrawer className={s.drawer} type={narrow ? 'overlay' : 'inline'} open={narrow ? open : true}
          onOpenChange={(_, data) => setOpen(data.open)} selectedValue={selected}>
          <NavDrawerHeader><div className={s.brand}><Brand /></div></NavDrawerHeader>
          {inAdmin ? <AdminNav /> : <ChatNav />}
          <NavDrawerFooter>
            {user?.role === 'admin' && !inAdmin && (
              <>
                <NavDivider />
                <NavItem value="admin" href="/admin" onClick={go('/admin')} icon={<DataBarVertical20Regular />}>Admin</NavItem>
              </>
            )}
            <div className={s.me}>
              <Avatar name={user?.full_name} color="colorful" size={32} />
              <div className={s.who}>
                <Text truncate wrap={false}>{user?.full_name}</Text>
                <Text size={200} className={s.role}>{user?.role === 'admin' ? 'Admin' : 'Employee'}</Text>
              </div>
              <Menu>
                <MenuTrigger disableButtonEnhancement>
                  <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label="Account" />
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    <MenuItem icon={<Key20Regular />} onClick={() => navigate('/change-password')}>Change password</MenuItem>
                    <MenuItem icon={<SignOut20Regular />} onClick={() => signOut()}>Sign out</MenuItem>
                  </MenuList>
                </MenuPopover>
              </Menu>
            </div>
          </NavDrawerFooter>
        </NavDrawer>
        <div className={s.main}><Outlet /></div>
      </div>
      <Toaster toasterId={TOASTER_ID} position="bottom" />
    </NavContext>
  )
}
