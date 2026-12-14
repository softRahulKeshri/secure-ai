import { Body1, Button, Field, MessageBar, MessageBarBody, Title3 } from '@fluentui/react-components'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { AuthShell } from '../../shared/components/AuthShell'
import { useFormStyles } from '../../shared/components/formStyles'
import { PasswordInput } from '../../shared/components/PasswordInput'
import { errorText, fieldErrors } from '../../shared/errors'
import { formatSeconds, useCountdown } from '../../shared/hooks/useCountdown'

const MIN_PASSWORD = 12
type Errors = { current_password?: string; new_password?: string; confirm?: string }

export default function ChangePasswordPage() {
  const s = useFormStyles()
  const { user, changePassword, signOut } = useAuth()
  const navigate = useNavigate()
  const forced = user?.must_change_password ?? false // signed in with a temporary password
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const wait = useCountdown()
  const waiting = wait.secondsLeft > 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {
      current_password: current ? undefined : `Enter your ${forced ? 'temporary' : 'current'} password.`,
      new_password: next.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.`
        : next === current ? 'The new password must be different.' : undefined,
      confirm: confirm === next ? undefined : "The passwords don't match.",
    }
    setErrors(found)
    if (found.current_password || found.new_password || found.confirm) return
    setProblem(null)
    setBusy(true)
    try {
      await changePassword(current, next)
      navigate('/chat', { replace: true, state: { notice: 'Your password is changed. Other devices were signed out.' } })
    } catch (err) {
      setBusy(false)
      if (err instanceof ApiError && err.code === 'wrong_password') return setErrors({ current_password: err.message })
      if (err instanceof ApiError && err.code === 'same_password') return setErrors({ new_password: err.message })
      if (err instanceof ApiError && err.status === 429) wait.start(err.retryAfter ?? 60)
      const byField = fieldErrors(err)
      if (Object.keys(byField).length) setErrors(byField)
      else setProblem(errorText(err))
    }
  }

  return (
    <AuthShell>
      <div className={s.heading}>
        <Title3 as="h1">{forced ? 'Choose a new password' : 'Change password'}</Title3>
        <Body1 className={s.muted}>
          {forced
            ? 'You signed in with a temporary password. Choose your own to continue.'
            : 'You stay signed in here. Every other device is signed out.'}
        </Body1>
      </div>
      {problem && (
        <MessageBar intent={waiting ? 'warning' : 'error'}>
          <MessageBarBody>{problem}{waiting && <> You can try again in <b>{formatSeconds(wait.secondsLeft)}</b>.</>}</MessageBarBody>
        </MessageBar>
      )}
      <form className={s.form} onSubmit={submit} noValidate>
        <Field label={forced ? 'Temporary password' : 'Current password'} required validationMessage={errors.current_password}>
          <PasswordInput autoComplete="current-password" value={current} onChange={(_, d) => { setCurrent(d.value); setErrors((e) => ({ ...e, current_password: undefined })) }} />
        </Field>
        <Field label="New password" required validationMessage={errors.new_password}
          hint={errors.new_password ? undefined : `At least ${MIN_PASSWORD} characters.`}>
          <PasswordInput autoComplete="new-password" value={next} onChange={(_, d) => { setNext(d.value); setErrors((e) => ({ ...e, new_password: undefined })) }} />
        </Field>
        <Field label="Type the new password again" required validationMessage={errors.confirm}>
          <PasswordInput autoComplete="new-password" value={confirm} onChange={(_, d) => { setConfirm(d.value); setErrors((e) => ({ ...e, confirm: undefined })) }} />
        </Field>
        <div className={s.actions}>
          <Button appearance="primary" size="large" type="submit" disabled={busy || waiting}>
            {busy ? 'Saving…' : 'Save password'}
          </Button>
          {forced
            ? <Button size="large" appearance="subtle" onClick={() => signOut()}>Sign out</Button>
            : <Button size="large" onClick={() => navigate(-1)}>Cancel</Button>}
        </div>
      </form>
    </AuthShell>
  )
}
