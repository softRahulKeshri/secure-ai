// The frame around sign-in, sign-up and password screens: a panel explaining AI Dome on the left
// (wide screens only), and the form card on the right.
import { Body1, Card, makeStyles, Title2, tokens } from '@fluentui/react-components'
import type { ReactNode } from 'react'
import { LoopingGatewaySteps } from '../motion/GatewaySteps'
import { Rise } from '../motion/Rise'
import { Brand } from './Brand'

const NARROW = '@media (max-width: 959px)'

const useStyles = makeStyles({
  page: {
    minHeight: '100vh', display: 'grid', gridTemplateColumns: '1.1fr 1fr',
    backgroundColor: tokens.colorNeutralBackground2,
    [NARROW]: { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  story: {
    backgroundColor: tokens.colorBrandBackground2, display: 'flex', flexDirection: 'column', justifyContent: 'center',
    gap: '28px', padding: '48px 56px',
    [NARROW]: { display: 'none' },
  },
  lead: { color: tokens.colorNeutralForeground2, marginTop: tokens.spacingVerticalS, maxWidth: '460px' },
  side: {
    display: 'grid', placeItems: 'center', padding: tokens.spacingHorizontalXL,
    [NARROW]: { padding: tokens.spacingHorizontalM },
  },
  card: { width: '100%', maxWidth: '400px', boxSizing: 'border-box', gap: tokens.spacingVerticalL },
  cardBrand: { display: 'none', [NARROW]: { display: 'block' } },
})

export function AuthShell({ children }: { children: ReactNode }) {
  const s = useStyles()
  return (
    <div className={s.page}>
      <section className={s.story} aria-label="About AI Dome">
        <Brand />
        <div>
          <Title2 as="p" block>Every question is checked before any AI sees it</Title2>
          <Body1 block className={s.lead}>
            AI Dome hides personal details, stops attacks on the assistant, and picks the right model for each question.
          </Body1>
        </div>
        <div aria-hidden="true"><LoopingGatewaySteps /></div>
      </section>
      <main className={s.side}>
        <Rise>
          <Card className={s.card} size="large">
            <div className={s.cardBrand}><Brand /></div>
            {children}
          </Card>
        </Rise>
      </main>
    </div>
  )
}
