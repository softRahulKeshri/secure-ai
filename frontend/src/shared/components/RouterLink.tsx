import { Link } from '@fluentui/react-components'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'

// A Fluent link that moves inside the app without reloading the page
export function RouterLink({ to, children }: { to: string; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <Link href={to} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return // let "open in new tab" work
      e.preventDefault()
      navigate(to)
    }}>
      {children}
    </Link>
  )
}
