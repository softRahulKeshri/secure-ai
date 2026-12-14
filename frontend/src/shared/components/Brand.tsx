import { makeStyles, Subtitle2, tokens } from '@fluentui/react-components'
import { ShieldCheckmark24Filled } from '@fluentui/react-icons'

const useStyles = makeStyles({
  root: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  icon: { color: tokens.colorBrandForeground1 },
})

export function Brand() {
  const s = useStyles()
  return <span className={s.root}><ShieldCheckmark24Filled className={s.icon} /><Subtitle2>AI Dome</Subtitle2></span>
}
