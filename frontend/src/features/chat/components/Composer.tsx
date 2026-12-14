// The chat box at the bottom: type, send or stop, pick a model
import { makeStyles, MessageBar, MessageBarActions, MessageBarBody, Button, tokens } from '@fluentui/react-components'
import { ChatInput, type EditorInputProps } from '@fluentui-copilot/react-copilot'
import { useEffect, useRef } from 'react'
import type { ModelChoice } from '../../../api/types'
import { formatSeconds } from '../../../shared/hooks/useCountdown'
import { ModelPicker } from './ModelPicker'

export const MAX_CHARS = 4000

const useStyles = makeStyles({
  composer: { padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalL}` },
  col: { maxWidth: '760px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  row: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', color: tokens.colorNeutralForeground3 },
  // Copilot puts the send button on its own row under the text, so it sits low in a tall box.
  // Here it shares the first row with the text and is centred against it; the character count keeps its row.
  inputWrapper: {
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    gridTemplateAreas: '"contentBefore input actions" "contentBefore attachments attachments" "contentBefore error error" "contentBefore count count"',
    alignItems: 'center',
  },
  actions: { alignSelf: 'center' },
})

export type Problem = { intent: 'warning' | 'error' | 'info'; text: string; retry?: () => void }

type Props = {
  draft: { text: string; version: number } // a new version puts `text` into the box
  onDraftChange: (text: string) => void
  onSend: (text: string) => void
  onStop: () => void
  sending: boolean
  waitSeconds: number // > 0 after too many messages: the box is locked until 0
  problem: Problem | null
  model: ModelChoice
  onModelChange: (m: ModelChoice) => void
}

type Editor = NonNullable<EditorInputProps['editorRef']>['current']

export function Composer(p: Props) {
  const s = useStyles()
  const editorRef = useRef<Editor>(null)
  const locked = p.waitSeconds > 0

  // Put the cursor back in the box whenever its text is replaced (sent, starter picked, restored)
  useEffect(() => {
    if (p.draft.version > 0) editorRef.current?.focus()
  }, [p.draft.version])

  return (
    <div className={s.composer}>
      <div className={s.col}>
        {locked && (
          <MessageBar intent="warning">
            <MessageBarBody>
              You've sent a lot of messages. You can send again in <b>{formatSeconds(p.waitSeconds)}</b>.
            </MessageBarBody>
          </MessageBar>
        )}
        {!locked && p.problem && (
          <MessageBar intent={p.problem.intent}>
            <MessageBarBody>{p.problem.text}</MessageBarBody>
            {p.problem.retry && (
              <MessageBarActions><Button size="small" onClick={p.problem.retry}>Try again</Button></MessageBarActions>
            )}
          </MessageBar>
        )}
        <ChatInput
          key={p.draft.version}
          defaultValue={p.draft.text}
          editorRef={editorRef}
          onChange={(_, d) => p.onDraftChange(d.value)}
          maxLength={MAX_CHARS}
          charactersRemainingMessage={(left) => `${left} characters left`}
          characterLimitErrorMessage={`Questions can be up to ${MAX_CHARS.toLocaleString()} characters.`}
          placeholderValue="Ask anything. Personal details are hidden before sending."
          aria-label="Your question"
          disabled={locked}
          isSending={p.sending}
          onStop={p.onStop}
          onSubmit={(_, d) => { if (!p.sending && d.value.trim()) p.onSend(d.value) }}
          inputWrapper={{ className: s.inputWrapper }}
          actions={{ className: s.actions }}
        />
        <div className={s.row}>
          <ModelPicker value={p.model} onChange={p.onModelChange} />
        </div>
      </div>
    </div>
  )
}
