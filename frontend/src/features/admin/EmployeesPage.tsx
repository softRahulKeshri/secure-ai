// /admin/employees: who can use AI Dome. Add people, change roles, turn accounts off, reset passwords.
import {
  Avatar, Badge, Button, Card, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Menu, MenuItem,
  MenuList, MenuPopover, MenuTrigger, Table, TableBody, TableCell, TableCellLayout, TableHeader, TableHeaderCell, TableRow, Toast,
  ToastTitle, useToastController,
} from '@fluentui/react-components'
import {
  Key20Regular, MoreHorizontal20Regular, PersonAdd20Regular, PersonProhibited20Regular, PersonAvailable20Regular, ShieldPerson20Regular,
} from '@fluentui/react-icons'
import { useState } from 'react'
import type { User } from '../../api/types'
import { useAuth } from '../../auth/useAuth'
import { errorText } from '../../shared/errors'
import { TOASTER_ID } from '../../shared/layout/navContext'
import { AddPersonDialog } from './components/AddPersonDialog'
import { AdminPage } from './components/AdminPage'
import { useAdminStyles } from './components/styles'
import { TempPasswordDialog } from './components/TempPasswordDialog'
import { when } from './format'
import { useResetPassword, useUpdateUser, useUsers } from './queries'

type Confirm = { kind: 'disable' | 'reset' | 'role'; user: User }

function StatusBadge({ user }: { user: User }) {
  if (!user.is_active) return <Badge appearance="tint" color="danger">Turned off</Badge>
  if (user.must_change_password) return <Badge appearance="tint" color="warning">Temporary password</Badge>
  return <Badge appearance="tint" color="success">Active</Badge>
}

export default function EmployeesPage() {
  const s = useAdminStyles()
  const { user: me } = useAuth()
  const users = useUsers()
  const update = useUpdateUser()
  const reset = useResetPassword()
  const { dispatchToast } = useToastController(TOASTER_ID)
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [secret, setSecret] = useState<{ title: string; who: string; password: string } | null>(null)

  const toast = (text: string, intent: 'success' | 'error' = 'success') =>
    dispatchToast(<Toast><ToastTitle>{text}</ToastTitle></Toast>, { intent })

  function enable(u: User) {
    update.mutate({ id: u.id, is_active: true }, {
      onSuccess: () => toast(`${u.full_name} can sign in again`), onError: (e) => toast(errorText(e), 'error'),
    })
  }

  function confirmed() {
    if (!confirm) return
    const u = confirm.user
    const done = () => setConfirm(null)
    const failed = (e: unknown) => { done(); toast(errorText(e), 'error') }
    if (confirm.kind === 'disable') {
      update.mutate({ id: u.id, is_active: false }, { onSuccess: () => { done(); toast(`${u.full_name} is turned off`) }, onError: failed })
    } else if (confirm.kind === 'role') {
      const role = u.role === 'admin' ? 'employee' : 'admin'
      update.mutate({ id: u.id, role }, {
        onSuccess: () => { done(); toast(`${u.full_name} is now ${role === 'admin' ? 'an admin' : 'an employee'}`) }, onError: failed,
      })
    } else {
      reset.mutate(u.id, {
        onSuccess: (r) => { done(); setSecret({ title: 'Password reset', who: u.full_name, password: r.temporary_password }) },
        onError: failed,
      })
    }
  }

  const busy = update.isPending || reset.isPending
  const confirmText = confirm && {
    disable: { title: `Turn off ${confirm.user.full_name}?`, body: 'They are signed out everywhere and cannot sign in until you turn them back on. Their messages stay in the log.', action: 'Turn off' },
    role: confirm.user.role === 'admin'
      ? { title: `Make ${confirm.user.full_name} an employee?`, body: 'They lose access to this dashboard.', action: 'Make employee' }
      : { title: `Make ${confirm.user.full_name} an admin?`, body: 'They will see this dashboard, every message and every score.', action: 'Make admin' },
    reset: { title: `Reset ${confirm.user.full_name}'s password?`, body: 'They are signed out everywhere and must sign in with a new temporary password.', action: 'Reset password' },
  }[confirm.kind]

  const list = [...(users.data?.users ?? [])].sort((a, b) => a.full_name.localeCompare(b.full_name))

  return (
    <AdminPage title="Employees" loading={users.isPending} error={users.isError ? users.error : undefined}
      onRetry={() => users.refetch()}
      actions={<Button appearance="primary" icon={<PersonAdd20Regular />} onClick={() => setAdding(true)}>Add person</Button>}>
      <Card className={s.card}>
        <div className={s.tableWrap}>
          <Table size="small" className={s.table} aria-label="People who can use AI Dome">
            <TableHeader><TableRow>
              <TableHeaderCell>Person</TableHeaderCell><TableHeaderCell>Role</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Last sign-in</TableHeaderCell><TableHeaderCell aria-label="Actions" />
            </TableRow></TableHeader>
            <TableBody>
              {list.map((u) => {
                const self = u.id === me?.id
                return (
                  <TableRow key={u.id}>
                    <TableCell>
                      <TableCellLayout media={<Avatar name={u.full_name} color="colorful" size={28} />} description={u.email}>
                        {u.full_name}{self && ' (you)'}
                      </TableCellLayout>
                    </TableCell>
                    <TableCell>{u.role === 'admin' ? <Badge appearance="filled" color="brand">Admin</Badge> : <Badge appearance="outline" color="informative">Employee</Badge>}</TableCell>
                    <TableCell><StatusBadge user={u} /></TableCell>
                    <TableCell>{when(u.last_login_at)}</TableCell>
                    <TableCell>
                      <Menu>
                        <MenuTrigger disableButtonEnhancement>
                          <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label={`Actions for ${u.full_name}`} />
                        </MenuTrigger>
                        <MenuPopover>
                          <MenuList>
                            <MenuItem icon={<ShieldPerson20Regular />} disabled={self} onClick={() => setConfirm({ kind: 'role', user: u })}>
                              {u.role === 'admin' ? 'Make employee' : 'Make admin'}
                            </MenuItem>
                            {u.is_active
                              ? <MenuItem icon={<PersonProhibited20Regular />} disabled={self} onClick={() => setConfirm({ kind: 'disable', user: u })}>Turn off</MenuItem>
                              : <MenuItem icon={<PersonAvailable20Regular />} onClick={() => enable(u)}>Turn on</MenuItem>}
                            <MenuItem icon={<Key20Regular />} disabled={self} onClick={() => setConfirm({ kind: 'reset', user: u })}>Reset password</MenuItem>
                          </MenuList>
                        </MenuPopover>
                      </Menu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </Card>

      <AddPersonDialog open={adding} onClose={() => setAdding(false)}
        onCreated={(u, password) => setSecret({ title: `${u.full_name} is added`, who: u.full_name, password })} />

      <Dialog open={confirm !== null} onOpenChange={(_, d) => { if (!d.open) setConfirm(null) }}>
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{confirmText?.title}</DialogTitle>
            <DialogContent>{confirmText?.body}</DialogContent>
            <DialogActions>
              <Button appearance="primary" onClick={confirmed} disabled={busy}>{busy ? 'Working…' : confirmText?.action}</Button>
              <Button onClick={() => setConfirm(null)}>Cancel</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      {secret && <TempPasswordDialog open title={secret.title} who={secret.who} password={secret.password} onClose={() => setSecret(null)} />}
    </AdminPage>
  )
}
