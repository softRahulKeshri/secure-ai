import { Body1, Title3 } from '@fluentui/react-components'
import { AuthShell } from '../shared/components/AuthShell'
import { useFormStyles } from '../shared/components/formStyles'
import { RouterLink } from '../shared/components/RouterLink'

export default function NotFoundPage() {
  const s = useFormStyles()
  return (
    <AuthShell>
      <div className={s.heading}>
        <Title3 as="h1">Page not found</Title3>
        <Body1 className={s.muted}>This address doesn't exist in AI Dome. Check the link, or go back to your chats.</Body1>
      </div>
      <Body1><RouterLink to="/chat">Go to chat</RouterLink></Body1>
    </AuthShell>
  )
}
