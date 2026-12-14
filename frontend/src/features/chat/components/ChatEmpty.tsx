// A new chat: a greeting, what AI Dome does, and a few questions to start from
import { Body1, makeStyles, Title2, tokens } from '@fluentui/react-components'
import { PromptStarter } from '@fluentui-copilot/react-copilot'
import { Lightbulb20Regular, ShieldCheckmark24Filled } from '@fluentui/react-icons'
import { GatewaySteps } from '../../../shared/motion/GatewaySteps'
import { GATEWAY_STEPS } from '../../../shared/motion/steps'

const STARTERS = [
  { category: 'Explain a concept', prompt: 'Explain JWT tokens in simple words' },
  { category: 'Write', prompt: 'Draft a polite reply to a vendor asking for a delay' },
  { category: 'Compare', prompt: 'Compare SQL and NoSQL for a mobile app' },
  { category: 'HR and policy', prompt: 'What should a new joiner know about leave?' },
]

const useStyles = makeStyles({
  hero: { textAlign: 'center', paddingTop: '10vh', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacingVerticalS },
  icon: { fontSize: '40px', color: tokens.colorBrandForeground1 },
  lead: { color: tokens.colorNeutralForeground3 },
  steps: { marginTop: tokens.spacingVerticalXL, maxWidth: '100%' },
  starters: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: tokens.spacingHorizontalM,
    marginTop: tokens.spacingVerticalXXL,
  },
})

export function ChatEmpty({ firstName, onPick }: { firstName: string; onPick: (prompt: string) => void }) {
  const s = useStyles()
  return (
    <>
      <div className={s.hero}>
        <ShieldCheckmark24Filled className={s.icon} />
        <Title2 as="h1">What do you need help with, {firstName}?</Title2>
        <Body1 className={s.lead}>Emails, phone numbers and IDs are hidden before your question leaves this page.</Body1>
        <div className={s.steps} aria-hidden="true"><GatewaySteps at={GATEWAY_STEPS.length} /></div>
      </div>
      <div className={s.starters}>
        {STARTERS.map((st) => (
          <PromptStarter key={st.prompt} icon={<Lightbulb20Regular />} category={st.category} prompt={st.prompt}
            onClick={() => onPick(st.prompt)} />
        ))}
      </div>
    </>
  )
}
