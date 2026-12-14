import { makeStyles, mergeClasses, Subtitle1, tokens } from '@fluentui/react-components'
import { ShieldCheckmark24Filled, ShieldCheckmark48Filled } from '@fluentui/react-icons'

const useStyles = makeStyles({
  root: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  // The mark: a white shield on a solid brand tile, so it reads as a logo rather than an icon
  mark: {
    display: 'inline-grid', placeItems: 'center', flexShrink: 0,
    backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand,
    boxShadow: tokens.shadow4,
  },
  small: { width: '32px', height: '32px', borderRadius: tokens.borderRadiusMedium, fontSize: '22px' },
  large: { width: '56px', height: '56px', borderRadius: tokens.borderRadiusXLarge, fontSize: '34px' },
  name: { fontWeight: tokens.fontWeightSemibold },
})

// `size`: 32 px next to the name and beside answers, 56 px on its own above a heading
export function LogoMark({ size = 'small' }: { size?: 'small' | 'large' }) {
  const s = useStyles()
  return (
    <span className={mergeClasses(s.mark, size === 'large' ? s.large : s.small)} aria-hidden="true">
      {size === 'large' ? <ShieldCheckmark48Filled fontSize="1em" /> : <ShieldCheckmark24Filled fontSize="1em" />}
    </span>
  )
}

export function Brand() {
  const s = useStyles()
  return <span className={s.root}><LogoMark /><Subtitle1 className={s.name}>AI Dome</Subtitle1></span>
}

