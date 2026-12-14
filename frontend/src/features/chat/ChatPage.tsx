// /chat (a new chat) and /chat/:conversationId. Sends questions and shows the thread.
import {
  Body1, Button, makeStyles, Spinner, Subtitle1, Title3, Toast, ToastTitle, tokens, useToastController,
} from '@fluentui/react-components'
import { CopilotChat } from '@fluentui-copilot/react-copilot'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { chatApi } from '../../api/chat'
import { ApiError } from '../../api/client'
import type { ModelChoice } from '../../api/types'
import { useAuth } from '../../auth/useAuth'
import { errorText } from '../../shared/errors'
import { useCountdown } from '../../shared/hooks/useCountdown'
import { TOASTER_ID } from '../../shared/layout/navContext'
import { PageHeader } from '../../shared/layout/PageHeader'
import { ChatEmpty } from './components/ChatEmpty'
import { ChatMenu } from './components/ChatMenu'
import { Composer, type Problem } from './components/Composer'
import { PendingTurn } from './components/PendingTurn'
import { Turn } from './components/Turn'
import { plainText } from '../../shared/hiddenData'
import { addReplyToCache, chatKeys, useConversation } from './queries'

const useStyles = makeStyles({
  page: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
  thread: { flex: 1, minHeight: 0, overflowY: 'auto', padding: `${tokens.spacingVerticalXXL} ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalS}` },
  col: { maxWidth: '760px', margin: '0 auto' },
  chat: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXL },
  title: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  center: { textAlign: 'center', paddingTop: '15vh', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacingVerticalM },
})

const MODEL_KEY = 'ai-dome-model'
const savedModel = (): ModelChoice => {
  const v = localStorage.getItem(MODEL_KEY)
  return v === 'small' || v === 'large' ? v : 'auto'
}

// The unsent question survives a trip to the sign-in page (session ended), for the same person only
let keptDraft: { userId: number; text: string } | null = null

export default function ChatPage() {
  const s = useStyles()
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const params = useParams()
  const id = params.conversationId ? Number(params.conversationId) : null
  const chat = useConversation(id)

  const [model, setModel] = useState<ModelChoice>(savedModel)
  const [draft, setDraft] = useState(() => ({
    text: keptDraft && keptDraft.userId === user?.id ? keptDraft.text : '', version: 0,
  }))
  const [pending, setPending] = useState<{ question: string; chatId: number | null } | null>(null)
  // The reply just received; `typed` is the question as typed, so the page can show its own details being hidden
  const [fresh, setFresh] = useState<{ messageId: number; notices: string[]; typed: string } | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const wait = useCountdown()
  const abort = useRef<AbortController | null>(null)
  const currentId = useRef(id)
  const threadRef = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)

  // A one-time message from the page before (e.g. "password changed"): show it once, then forget it
  const location = useLocation()
  const { dispatchToast } = useToastController(TOASTER_ID)
  const notice = (location.state as { notice?: string } | null)?.notice
  useEffect(() => {
    if (!notice) return
    dispatchToast(<Toast><ToastTitle>{notice}</ToastTitle></Toast>, { intent: 'success' })
    navigate('.', { replace: true, state: null })
  }, [notice, dispatchToast, navigate])

  // Opening another chat clears the last chat's error
  useEffect(() => {
    if (currentId.current !== id) setProblem(null)
    currentId.current = id
  }, [id])

  const putInBox = (text: string) => setDraft((d) => ({ text, version: d.version + 1 }))
  const rememberDraft = (text: string) => { keptDraft = user ? { userId: user.id, text } : null }

  async function send(question: string) {
    const chatId = currentId.current
    const controller = new AbortController()
    abort.current = controller
    setPending({ question, chatId })
    setProblem(null)
    putInBox('')
    rememberDraft('')
    atBottom.current = true
    try {
      const reply = await chatApi.send(question, chatId, model, controller.signal)
      addReplyToCache(queryClient, reply, question)
      setFresh({ messageId: reply.message_id, notices: reply.notices ?? [], typed: question })
      // A new chat now has an address. Go there, unless the person already moved on.
      if (chatId === null && currentId.current === null) {
        currentId.current = reply.conversation_id
        navigate(`/chat/${reply.conversation_id}`)
      }
    } catch (err) {
      putInBox(question) // never lose what they typed
      rememberDraft(question)
      if (controller.signal.aborted) {
        setProblem({ intent: 'info', text: 'Stopped waiting. If AI Dome had already finished, the answer is saved in this chat.' })
        void queryClient.invalidateQueries({ queryKey: chatKeys.list })
        if (chatId) void queryClient.invalidateQueries({ queryKey: chatKeys.one(chatId) })
      } else if (err instanceof ApiError && err.status === 429) {
        wait.start(err.retryAfter ?? 60)
      } else if (err instanceof ApiError && err.status === 404) {
        void queryClient.invalidateQueries({ queryKey: chatKeys.list })
        setProblem({ intent: 'error', text: "This chat isn't available any more. Start a new chat to ask again." })
      } else {
        setProblem({ intent: 'error', text: errorText(err), retry: () => void send(question) })
      }
    } finally {
      abort.current = null
      setPending(null)
    }
  }

  // Keep the newest message in view, unless the person scrolled up to read
  const messages = chat.data?.messages
  const showPending = pending !== null && pending.chatId === id
  useLayoutEffect(() => {
    const el = threadRef.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [messages?.length, showPending, id])

  const chooseModel = (m: ModelChoice) => { setModel(m); localStorage.setItem(MODEL_KEY, m) }
  const firstName = user?.full_name.split(' ')[0] ?? ''
  const notFound = chat.error instanceof ApiError && chat.error.status === 404

  let body
  if (id === null) {
    body = showPending ? <PendingTurn question={pending.question} /> : <ChatEmpty firstName={firstName} onPick={putInBox} />
  } else if (notFound) {
    body = (
      <div className={s.center}>
        <Title3 as="h1">This chat isn't available</Title3>
        <Body1>It may have been deleted, or the link is wrong.</Body1>
        <Button appearance="primary" onClick={() => navigate('/chat')}>New chat</Button>
      </div>
    )
  } else if (chat.isError) {
    body = (
      <div className={s.center}>
        <Body1>{errorText(chat.error)}</Body1>
        <Button onClick={() => chat.refetch()}>Try again</Button>
      </div>
    )
  } else if (!chat.data) {
    body = <div className={s.center}><Spinner label="Loading the chat…" /></div>
  } else {
    body = (
      <CopilotChat className={s.chat}>
        {chat.data.messages.map((m) => (
          <Turn key={m.id} message={m} fresh={fresh?.messageId === m.id}
            notices={fresh?.messageId === m.id ? fresh.notices : undefined}
            typed={fresh?.messageId === m.id ? fresh.typed : undefined} />
        ))}
        {showPending && <PendingTurn question={pending.question} />}
      </CopilotChat>
    )
  }

  return (
    <div className={s.page}>
      <PageHeader
        title={chat.data && id !== null ? <Subtitle1 as="h1" className={s.title}>{plainText(chat.data.conversation.title)}</Subtitle1> : undefined}
        actions={chat.data && id !== null ? <ChatMenu chat={chat.data.conversation} /> : undefined}
      />
      <div className={s.thread} ref={threadRef}
        onScroll={(e) => {
          const el = e.currentTarget
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}>
        <div className={s.col}>{body}</div>
      </div>
      {!notFound && (
        <Composer
          draft={draft}
          onDraftChange={rememberDraft}
          onSend={(q) => void send(q)}
          onStop={() => abort.current?.abort()}
          sending={pending !== null}
          waitSeconds={wait.secondsLeft}
          problem={problem}
          model={model}
          onModelChange={chooseModel}
        />
      )}
    </div>
  )
}
