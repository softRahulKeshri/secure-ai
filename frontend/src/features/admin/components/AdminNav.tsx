// The side navigation on admin pages
import { NavDrawerBody, NavItem, NavSectionHeader } from '@fluentui/react-components'
import {
  ArrowLeft20Regular, DataBarVertical20Regular, DocumentSearch20Regular, People20Regular, PersonAdd20Regular, Savings20Regular,
} from '@fluentui/react-icons'
import type { MouseEvent, ReactElement } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useNav } from '../../../shared/layout/navContext'

const PAGES: { value: string; path: string; label: string; icon: ReactElement }[] = [
  { value: 'overview', path: '/admin', label: 'Overview', icon: <DataBarVertical20Regular /> },
  { value: 'people', path: '/admin/people', label: 'People', icon: <People20Regular /> },
  { value: 'messages', path: '/admin/messages', label: 'Message log', icon: <DocumentSearch20Regular /> },
  { value: 'savings', path: '/admin/savings', label: 'Savings', icon: <Savings20Regular /> },
  { value: 'employees', path: '/admin/employees', label: 'Employees', icon: <PersonAdd20Regular /> },
]

export function AdminNav() {
  const navigate = useNavigate()
  const { closeNav } = useNav()
  const [params] = useSearchParams()
  const days = params.get('days')

  const go = (to: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    navigate(to)
    closeNav()
  }
  const withPeriod = (path: string) => (days ? `${path}?days=${days}` : path) // keep the chosen period

  return (
    <NavDrawerBody>
      <NavItem value="chat" href="/chat" onClick={go('/chat')} icon={<ArrowLeft20Regular />}>Back to chat</NavItem>
      <NavSectionHeader>Admin</NavSectionHeader>
      {PAGES.map((p) => (
        <NavItem key={p.value} value={p.value} href={withPeriod(p.path)} onClick={go(withPeriod(p.path))} icon={p.icon}>
          {p.label}
        </NavItem>
      ))}
    </NavDrawerBody>
  )
}

