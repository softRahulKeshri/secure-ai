// Add a person: email, name and role. The backend makes a temporary password.
import {
  Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Dropdown, Field, Input, makeStyles,
  MessageBar, MessageBarBody, Option, tokens,
} from '@fluentui/react-components'
import { useState, type FormEvent } from 'react'
import { ApiError } from '../../../api/client'
import type { Role, User } from '../../../api/types'
import { errorText, fieldErrors } from '../../../shared/errors'
import { useCreateUser } from '../queries'

const useStyles = makeStyles({ form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM } })

type Props = { open: boolean; onClose: () => void; onCreated: (user: User, password: string) => void }

export function AddPersonDialog({ open, onClose, onCreated }: Props) {
  const s = useStyles()
  const create = useCreateUser()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('employee')
  const [errors, setErrors] = useState<{ email?: string; full_name?: string }>({})

  const close = () => { setEmail(''); setName(''); setRole('employee'); setErrors({}); create.reset(); onClose() }

  function submit(e: FormEvent) {
    e.preventDefault()
    const found = { email: email.trim() ? undefined : 'Enter their work email.', full_name: name.trim() ? undefined : 'Enter their name.' }
    setErrors(found)
    if (found.email || found.full_name) return
    create.mutate({ email: email.trim(), full_name: name.trim(), role }, {
      onSuccess: (r) => { close(); onCreated(r.user, r.temporary_password) },
      onError: (err) => {
        if (err instanceof ApiError && err.code === 'email_exists') setErrors({ email: err.message })
        else setErrors(fieldErrors(err))
      },
    })
  }

  const byField = Object.keys(errors).some((k) => errors[k as keyof typeof errors])
  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) close() }}>
      <DialogSurface>
        <form onSubmit={submit} noValidate>
          <DialogBody>
            <DialogTitle>Add a person</DialogTitle>
            <DialogContent className={s.form}>
              {create.isError && !byField && <MessageBar intent="error"><MessageBarBody>{errorText(create.error)}</MessageBarBody></MessageBar>}
              <Field label="Work email" required validationMessage={errors.email}>
                <Input type="email" value={email} onChange={(_, d) => { setEmail(d.value); setErrors((x) => ({ ...x, email: undefined })) }} autoFocus />
              </Field>
              <Field label="Name" required validationMessage={errors.full_name}>
                <Input value={name} maxLength={120} onChange={(_, d) => { setName(d.value); setErrors((x) => ({ ...x, full_name: undefined })) }} />
              </Field>
              <Field label="Role" hint="Admins see this dashboard, every message and every score.">
                <Dropdown value={role === 'admin' ? 'Admin' : 'Employee'} selectedOptions={[role]}
                  onOptionSelect={(_, d) => setRole(d.optionValue as Role)}>
                  <Option value="employee">Employee</Option>
                  <Option value="admin">Admin</Option>
                </Dropdown>
              </Field>
            </DialogContent>
            <DialogActions>
              <Button appearance="primary" type="submit" disabled={create.isPending}>{create.isPending ? 'Adding…' : 'Add person'}</Button>
              <Button onClick={close}>Cancel</Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
