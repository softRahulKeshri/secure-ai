// One question and what came back: the answer, or why it was stopped
import {
  Button, makeStyles, MessageBar, MessageBarBody, MessageBarTitle, tokens, Tooltip, useToastController, Toast, ToastTitle,
} from '@fluentui/react-components'
import { AiGeneratedDisclaimer, CopilotMessage, UserMessage } from '@fluentui-copilot/react-copilot'
import { Copy20Regular, ShieldDismiss20Filled } from '@fluentui/react-icons'
import type { Message } from '../../../api/types'
import { TOASTER_ID } from '../../../shared/layout/navContext'
import { Rise } from '../../../shared/motion/Rise'
import { MaskedText } from '../../../shared/components/MaskedText'
import { LogoMark } from '../../../shared/components/Brand'

const useStyles = makeStyles({
  turn: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  answer: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 },
  disclaimer: { fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200 }, // 12px; Copilot's default is 10px
  blocked: { maxWidth: '560px' },
  notices: { color: tokens.colorNeutralForeground3 },
})

// The tags in the question already show what was hidden from it, so this notice would only repeat them
const REPEATS_TAGS = /^We hid personal details \(.*\) before sending your message\.$/

const BLOCKED_TITLE = { blocked: 'Blocked by the security policy', error: "This question wasn't answered" }

type Props = { message: Message; notices?: string[]; fresh?: boolean; typed?: string }

export function Turn({ message, notices = [], fresh = false, typed }: Props) {
  const s = useStyles()
  const { dispatchToast } = useToastController(TOASTER_ID)

  async function copy() {
    await navigator.clipboard.writeText(message.answer ?? '')
    dispatchToast(<Toast><ToastTitle>Answer copied</ToastTitle></Toast>, { intent: 'success', timeout: 2000 })
  }

  // Only notes that add something, such as a removed password; the tags already show hidden details
  const footnote = notices.filter((n) => !REPEATS_TAGS.test(n)).join(' ')

  const reply = message.status === 'answered'
    ? (
      <CopilotMessage
        name="AI Dome"
        accessibleHeading="AI Dome said: "
        announcement={fresh ? `AI Dome answered: ${message.answer ?? ''}` : undefined}
        avatar={<LogoMark />}
        actions={
          <Tooltip content="Copy answer" relationship="label">
            <Button appearance="transparent" size="small" icon={<Copy20Regular />} onClick={copy} />
          </Tooltip>
        }
        disclaimer={<AiGeneratedDisclaimer className={s.disclaimer}>AI-generated content may be incorrect</AiGeneratedDisclaimer>}
        footnote={footnote ? <span className={s.notices}>{footnote}</span> : undefined}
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
      <UserMessage><MaskedText text={message.question} fresh={fresh} typed={typed} /></UserMessage>
      {fresh ? <Rise delay={250}><div>{reply}</div></Rise> : reply}
    </div>
  )
}
