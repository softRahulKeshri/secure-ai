import { makeStyles, tokens } from '@fluentui/react-components'
import type { ReactNode } from 'react'
import { NavButton } from './NavButton'

const useStyles = makeStyles({
  head: {
    display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, minHeight: '52px', boxSizing: 'border-box',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalL}`,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  title: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' },
  end: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
})

// The bar at the top of every signed-in page: ☰ on narrow screens, a title, and actions
export function PageHeader({ title, actions }: { title?: ReactNode; actions?: ReactNode }) {
  const s = useStyles()
  return (
    <div className={s.head}>
      <NavButton />
      <div className={s.title}>{title}</div>
      {actions && <div className={s.end}>{actions}</div>}
    </div>
  )
}
