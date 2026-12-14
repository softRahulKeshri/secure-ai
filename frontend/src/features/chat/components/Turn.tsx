// One question and what came back: the answer, or why it was stopped
import {
  Avatar, Button, makeStyles, MessageBar, MessageBarBody, MessageBarTitle, tokens, Tooltip, useToastController, Toast, ToastTitle,
} from '@fluentui/react-components'
import { AiGeneratedDisclaimer, CopilotMessage, UserMessage } from '@fluentui-copilot/react-copilot'
import { Copy20Regular, ShieldCheckmark24Filled, ShieldDismiss20Filled } from '@fluentui/react-icons'
import type { Message } from '../../../api/types'
import { TOASTER_ID } from '../../../shared/layout/navContext'
import { Rise } from '../../../shared/motion/Rise'
import { CheckTrail } from './CheckTrail'
import { MaskedText } from '../../../shared/components/MaskedText'

const useStyles = makeStyles({
  turn: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  answer: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 },
  blocked: { maxWidth: '560px' },
  notices: { color: tokens.colorNeutralForeground3 },
})

const BLOCKED_TITLE = { blocked: 'Blocked by the security policy', error: "This question wasn't answered" }

type Props = { message: Message; notices?: string[]; fresh?: boolean }

export function Turn({ message, notices = [], fresh = false }: Props) {
  const s = useStyles()
  const { dispatchToast } = useToastController(TOASTER_ID)

  async function copy() {
    await navigator.clipboard.writeText(message.answer ?? '')
    dispatchToast(<Toast><ToastTitle>Answer copied</ToastTitle></Toast>, { intent: 'success', timeout: 2000 })
  }

  const reply = message.status === 'answered'
    ? (
      <CopilotMessage
        name="AI Dome"
        accessibleHeading="AI Dome said: "
        announcement={fresh ? `AI Dome answered: ${message.answer ?? ''}` : undefined}
        avatar={<Avatar icon={<ShieldCheckmark24Filled />} color="brand" size={28} shape="square" />}
        actions={
          <Tooltip content="Copy answer" relationship="label">
            <Button appearance="transparent" size="small" icon={<Copy20Regular />} onClick={copy} />
          </Tooltip>
        }
        disclaimer={<AiGeneratedDisclaimer>AI-generated content may be incorrect</AiGeneratedDisclaimer>}
        footnote={notices.length ? <span className={s.notices}>{notices.join(' ')}</span> : undefined}
      >
        <p className={s.answer}>{message.answer}</p>
      </CopilotMessage>
    )
    : (
      <MessageBar intent="error" layout="multiline" icon={<ShieldDismiss20Filled />} className={s.blocked}
        role={fresh ? 'alert' : undefined}>
        <MessageBarBody>
          <MessageBarTitle>{BLOCKED_TITLE[message.status === 'error' ? 'error' : 'blocked']}</MessageBarTitle>
          {message.user_message}
        </MessageBarBody>
      </MessageBar>
    )

  return (
    <div className={s.turn}>
      <UserMessage><MaskedText text={message.question} fresh={fresh} /></UserMessage>
      <CheckTrail message={message} fresh={fresh} />
      {fresh ? <Rise delay={250}><div>{reply}</div></Rise> : reply}
    </div>
  )
}
