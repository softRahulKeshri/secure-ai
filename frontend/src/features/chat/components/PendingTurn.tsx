// While a question is in the gateway: show it as typed, and play the six steps
import { makeStyles, tokens } from '@fluentui/react-components'
import { UserMessage } from '@fluentui-copilot/react-copilot'
import { useEffect, useState } from 'react'
import { GatewaySteps } from '../../../shared/motion/GatewaySteps'
import { useReducedMotion } from '../../../shared/motion/useReducedMotion'
import { Rise } from '../../../shared/motion/Rise'

const WRITING = 4 // "Write the answer": the steps wait here until the reply arrives
const STEP_MS = 550

const useStyles = makeStyles({
  turn: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  steps: { display: 'flex', justifyContent: 'flex-end' },
  question: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
})

export function PendingTurn({ question }: { question: string }) {
  const s = useStyles()
  const reduced = useReducedMotion()
  const [at, setAt] = useState(1)
  useEffect(() => {
    if (reduced) return
    const timer = setInterval(() => setAt((a) => Math.min(a + 1, WRITING)), STEP_MS)
    return () => clearInterval(timer)
  }, [reduced])

  return (
    <div className={s.turn} aria-busy="true">
      <UserMessage><span className={s.question}>{question}</span></UserMessage>
      <Rise>
        <div className={s.steps} role="status" aria-label="AI Dome is checking your question">
          <GatewaySteps at={reduced ? WRITING : at} />
        </div>
      </Rise>
    </div>
  )
}
