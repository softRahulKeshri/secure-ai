import { Hamburger } from '@fluentui/react-components'
import { useNav } from './navContext'

// The ☰ button that opens the side navigation. Only shown on narrow screens.
export function NavButton() {
  const { narrow, openNav } = useNav()
  if (!narrow) return null
  return <Hamburger onClick={openNav} aria-label="Open navigation" />
}
