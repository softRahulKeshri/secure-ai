import { Body1, Button, Caption1, Field, Input, Link, MessageBar, MessageBarBody, Title3 } from '@fluentui/react-components'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { authApi } from '../../api/auth'
import { ApiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { AuthShell } from '../../shared/components/AuthShell'
import { useFormStyles } from '../../shared/components/formStyles'
import { PasswordInput } from '../../shared/components/PasswordInput'
import { RouterLink } from '../../shared/components/RouterLink'
import { errorText, fieldErrors } from '../../shared/errors'
import { formatSeconds, useCountdown } from '../../shared/hooks/useCountdown'

const MIN_PASSWORD = 12
type Errors = { email?: string; code?: string; full_name?: string; password?: string }

export default function SignUpPage() {
  const s = useFormStyles()
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState<'email' | 'details'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const resend = useCountdown() // the backend refuses a new code for a short while
  const wait = useCountdown() // after a 429
  const waiting = wait.secondsLeft > 0

  function failed(err: unknown) {
    if (err instanceof ApiError && err.status === 429) wait.start(err.retryAfter ?? 60)
    if (err instanceof ApiError && err.code === 'invalid_code') {
      setErrors({ code: err.message })
    } else {
      const byField = fieldErrors(err)
      if (Object.keys(byField).length) setErrors(byField)
      else setProblem(errorText(err))
    }
    setBusy(false)
  }

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    if (!email.trim()) return setErrors({ email: 'Enter your work email.' })
    setErrors({})
    setProblem(null)
    setBusy(true)
    try {
      const reply = await authApi.requestCode(email.trim())
      resend.start(reply.resend_after_seconds)
      setNotice(step === 'details' ? 'A new code is on its way. Only the newest code works.' : null)
      setStep('details')
      setBusy(false)
    } catch (err) {
      failed(err)
    }
  }

  async function createAccount(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {
      code: /^\d{6}$/.test(code.trim()) ? undefined : 'Enter the 6-digit code from the email.',
      full_name: name.trim() ? undefined : 'Enter your name.',
      password: password.length >= MIN_PASSWORD ? undefined : `Use at least ${MIN_PASSWORD} characters.`,
    }
    setErrors(found)
    if (found.code || found.full_name || found.password) return
    setProblem(null)
    setBusy(true)
    try {
      await signUp({ email: email.trim(), code: code.trim(), full_name: name.trim(), password })
      navigate('/chat', { replace: true })
    } catch (err) {
      failed(err)
    }
  }

  const problemBar = problem && (
    <MessageBar intent={waiting ? 'warning' : 'error'}>
      <MessageBarBody>{problem}{waiting && <> You can try again in <b>{formatSeconds(wait.secondsLeft)}</b>.</>}</MessageBarBody>
    </MessageBar>
  )

  if (step === 'email') {
    return (
      <AuthShell>
        <div className={s.heading}>
          <Caption1 className={s.muted}>Step 1 of 2</Caption1>
          <Title3 as="h1">Create your account</Title3>
          <Body1 className={s.muted}>Enter the work email your admin invited. We'll email you a 6-digit code.</Body1>
        </div>
        {problemBar}
        <form className={s.form} onSubmit={sendCode} noValidate>
          <Field label="Work email" required validationMessage={errors.email}>
            <Input type="email" autoComplete="email" value={email} onChange={(_, d) => { setEmail(d.value); setErrors((e) => ({ ...e, email: undefined })) }} />
          </Field>
          <Button appearance="primary" size="large" type="submit" disabled={busy || waiting}>
            {busy ? 'Sending…' : 'Send code'}
          </Button>
        </form>
        <Caption1>Already have an account? <RouterLink to="/signin">Sign in</RouterLink></Caption1>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <div className={s.heading}>
        <Caption1 className={s.muted}>Step 2 of 2</Caption1>
        <Title3 as="h1">Check your email</Title3>
        {/* Same words whether or not the email is invited: nobody learns who is on the list */}
        <Body1 className={s.muted}>If {email.trim()} is invited, a 6-digit code is on its way. It works for a few minutes.</Body1>
      </div>
      {notice && <MessageBar intent="success"><MessageBarBody>{notice}</MessageBarBody></MessageBar>}
      {problemBar}
      <form className={s.form} onSubmit={createAccount} noValidate>
        <Field label="Code" required validationMessage={errors.code}>
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={(_, d) => { setCode(d.value.replace(/\D/g, '')); setErrors((e) => ({ ...e, code: undefined })) }} />
        </Field>
        <Field label="Your name" required validationMessage={errors.full_name}>
          <Input autoComplete="name" value={name} onChange={(_, d) => { setName(d.value); setErrors((e) => ({ ...e, full_name: undefined })) }} />
        </Field>
        <Field label="Password" required validationMessage={errors.password}
          hint={errors.password ? undefined : `At least ${MIN_PASSWORD} characters.`}>
          <PasswordInput autoComplete="new-password" value={password} onChange={(_, d) => { setPassword(d.value); setErrors((e) => ({ ...e, password: undefined })) }} />
        </Field>
        <Button appearance="primary" size="large" type="submit" disabled={busy || waiting}>
          {busy ? 'Creating your account…' : 'Create account'}
        </Button>
      </form>
      <div className={s.actions}>
        <Caption1>
          <Link disabled={resend.secondsLeft > 0 || busy} onClick={() => sendCode()}>Send a new code</Link>
          {resend.secondsLeft > 0 && <> (available in {formatSeconds(resend.secondsLeft)})</>}
        </Caption1>
        <Caption1>
          <Link onClick={() => { setStep('email'); setCode(''); setErrors({}); setProblem(null); setNotice(null) }}>
            Use a different email
          </Link>
        </Caption1>
      </div>
    </AuthShell>
  )
}
