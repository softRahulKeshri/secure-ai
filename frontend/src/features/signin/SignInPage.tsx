import { Body1, Button, Caption1, Field, Input, MessageBar, MessageBarBody, Title3 } from '@fluentui/react-components'
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { AuthShell } from '../../shared/components/AuthShell'
import { useFormStyles } from '../../shared/components/formStyles'
import { PasswordInput } from '../../shared/components/PasswordInput'
import { RouterLink } from '../../shared/components/RouterLink'
import { errorText } from '../../shared/errors'
import { formatSeconds, useCountdown } from '../../shared/hooks/useCountdown'

type Errors = { email?: string; password?: string }

export default function SignInPage() {
  const s = useFormStyles()
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/chat'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const wait = useCountdown()
  const waiting = wait.secondsLeft > 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    const missing: Errors = {
      email: email.trim() ? undefined : 'Enter your work email.',
      password: password ? undefined : 'Enter your password.',
    }
    setErrors(missing)
    if (missing.email || missing.password) return

    setBusy(true)
    setProblem(null)
    try {
      await signIn(email.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) wait.start(err.retryAfter ?? 60)
      setProblem(errorText(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell>
      <div className={s.heading}>
        <Title3 as="h1">Sign in</Title3>
        <Body1 className={s.muted}>Use your work email. Messages are checked before any AI model sees them.</Body1>
      </div>
      {problem && (
        <MessageBar intent={waiting ? 'warning' : 'error'}>
          <MessageBarBody>{problem}{waiting && <> You can try again in <b>{formatSeconds(wait.secondsLeft)}</b>.</>}</MessageBarBody>
        </MessageBar>
      )}
      <form className={s.form} onSubmit={submit} noValidate>
        <Field label="Work email" required validationMessage={errors.email}>
          <Input type="email" autoComplete="username" value={email} onChange={(_, d) => { setEmail(d.value); setErrors((e) => ({ ...e, email: undefined })) }} />
        </Field>
        <Field label="Password" required validationMessage={errors.password}>
          <PasswordInput autoComplete="current-password" value={password} onChange={(_, d) => { setPassword(d.value); setErrors((e) => ({ ...e, password: undefined })) }} />
        </Field>
        <Button appearance="primary" size="large" type="submit" disabled={busy || waiting}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <Caption1>Invited to AI Dome? <RouterLink to="/signup">Create your account</RouterLink></Caption1>
    </AuthShell>
  )
}
