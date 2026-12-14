// While a question is in the gateway: show it as typed, and one status line where the answer will appear.
// The line names the check in progress, so the wait reads as work being done.
import { Body1, makeStyles, Spinner, tokens } from '@fluentui/react-components'
import { UserMessage } from '@fluentui-copilot/react-copilot'
import { useEffect, useState } from 'react'
import { LogoMark } from '../../../shared/components/Brand'
import { Rise } from '../../../shared/motion/Rise'

// The checks before the model run in well under a second; the last line stays until the answer arrives
const STATUS = ['Hiding personal details…', 'Checking for attacks…', 'Picking a model…', 'Writing the answer…']
const STEP_MS = 600

const useStyles = makeStyles({
  turn: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  question: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  status: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, color: tokens.colorNeutralForeground2 },
})

export function PendingTurn({ question }: { question: string }) {
  const s = useStyles()
  const [at, setAt] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setAt((a) => Math.min(a + 1, STATUS.length - 1)), STEP_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className={s.turn} aria-busy="true">
      <UserMessage><span className={s.question}>{question}</span></UserMessage>
      <Rise>
        <div className={s.status}>
          <LogoMark />
          <Spinner size="extra-tiny" aria-hidden="true" />
          <Body1 role="status" aria-live="polite">{STATUS[at]}</Body1>
        </div>
      </Rise>
    </div>
  )
}
