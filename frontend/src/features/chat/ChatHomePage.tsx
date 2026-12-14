import { Body1, MessageBar, MessageBarBody, Title2 } from '@fluentui/react-components'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/useAuth'

export default function ChatHomePage() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  // A one-time message from the page before (e.g. "password changed"). Keep it on screen,
  // but drop it from browser history so a reload doesn't show it again.
  const [notice] = useState(() => (location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if (location.state) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  return (
    <>
      {notice && <MessageBar intent="success"><MessageBarBody>{notice}</MessageBarBody></MessageBar>}
      <Title2 as="h1">What do you need help with, {user?.full_name.split(' ')[0]}?</Title2>
      <Body1 block>The chat is built in F4.</Body1>
    </>
  )
}
