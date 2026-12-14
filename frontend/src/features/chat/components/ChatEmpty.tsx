// A new chat: a greeting, what AI Dome does, and a few questions to start from
import { Body1, makeStyles, Title2, tokens } from '@fluentui/react-components'
import { PromptStarter } from '@fluentui-copilot/react-copilot'
import { Lightbulb20Regular } from '@fluentui/react-icons'
import { LogoMark } from '../../../shared/components/Brand'
import { GatewayDemo } from '../../../shared/motion/GatewayDemo'

const STARTERS = [
  { category: 'Explain a concept', prompt: 'Explain JWT tokens in simple words' },
  { category: 'Write', prompt: 'Draft a polite reply to a vendor asking for a delay' },
  { category: 'Compare', prompt: 'Compare SQL and NoSQL for a mobile app' },
  { category: 'HR and policy', prompt: 'What should a new joiner know about leave?' },
]

const useStyles = makeStyles({
  hero: { textAlign: 'center', paddingTop: '10vh', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacingVerticalS },
  lead: { color: tokens.colorNeutralForeground3 },
  demo: { marginTop: tokens.spacingVerticalL, width: '100%', display: 'flex', justifyContent: 'center' },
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
        <LogoMark size="large" />
        <Title2 as="h1">What do you need help with, {firstName}?</Title2>
        <Body1 className={s.lead}>Emails, phone numbers and IDs are hidden before your question leaves this page.</Body1>
        <div className={s.demo} aria-hidden="true"><GatewayDemo /></div>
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
