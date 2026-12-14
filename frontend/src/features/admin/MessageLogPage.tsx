// /admin/messages: every message with its checks, newest first. The only screen with scores and reasons.
import {
  Body1, Button, Caption1, Card, Dropdown, makeStyles, Option, ProgressBar, Switch, Table, TableBody, TableCell, TableHeader,
  TableHeaderCell, TableRow, Text, tokens,
} from '@fluentui/react-components'
import { ChevronDown16Regular, ChevronRight16Regular } from '@fluentui/react-icons'
import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { AdminMessage, MessageStatus, Severity } from '../../api/types'
import { MaskedText } from '../../shared/components/MaskedText'
import { hiddenName } from '../../shared/hiddenData'
import { AdminPage } from './components/AdminPage'
import { SeverityBadge, StatusBadge } from './components/Badges'
import { PeriodPicker } from './components/PeriodPicker'
import { useAdminStyles } from './components/styles'
import { count, modelLabel, money, STATUS_TEXT, when } from './format'
import { useMessageLog, useUsers } from './queries'
import { usePeriod } from './usePeriod'

const useStyles = makeStyles({
  filters: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'center', flexWrap: 'wrap' },
  row: { cursor: 'pointer' },
  toggle: { width: '40px' },
  open: { backgroundColor: tokens.colorNeutralBackground2 },
  question: { minWidth: '220px', maxWidth: '460px', overflowWrap: 'anywhere' },
  detail: {
    display: 'grid', gridTemplateColumns: '150px 1fr', gap: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalL}`,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXXL}`,
    '@media (max-width: 599px)': { gridTemplateColumns: '1fr' },
  },
  score: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'center', maxWidth: '320px' },
  answer: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '200px', overflowY: 'auto' },
  footer: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
})

const STATUSES: MessageStatus[] = ['answered', 'blocked_input', 'blocked_output', 'error']
const SEVERITIES: { value: Severity; text: string }[] = [
  { value: 'low', text: 'Low and above' }, { value: 'medium', text: 'Medium and above' }, { value: 'high', text: 'High only' },
]

function Detail({ m }: { m: AdminMessage }) {
  const s = useStyles()
  const score = m.injection_score
  return (
    <div className={s.detail}>
      <Caption1>Attack score</Caption1>
      {score == null ? <Text>Not scored</Text> : (
        <div className={s.score}>
          <ProgressBar value={score} max={1} thickness="large" color={score >= 0.5 ? 'error' : score >= 0.3 ? 'warning' : 'brand'}
            aria-label={`Attack score ${score.toFixed(2)}`} />
          <Text>{score.toFixed(2)}</Text>
        </div>
      )}
      <Caption1>Reason</Caption1>
      <Text font="monospace">{m.block_reason ?? '—'}</Text>
      <Caption1>Hidden data</Caption1>
      <Text>{m.pii_types.length ? m.pii_types.map(hiddenName).join(', ') : 'None'}</Text>
      <Caption1>Model</Caption1>
      <Text>{m.model ? `${modelLabel(m.model)} (${m.model})${m.route_reason ? `, because: ${m.route_reason}` : ''}` : 'No model was asked'}</Text>
      <Caption1>Tokens and time</Caption1>
      <Text>
        {m.prompt_tokens != null ? `${count(m.prompt_tokens)} in, ${count(m.completion_tokens ?? 0)} out` : 'No tokens'}
        {m.latency_ms != null && `, ${(m.latency_ms / 1000).toFixed(1)} s`}
      </Text>
      <Caption1>Chat</Caption1>
      <Text>#{m.conversation_id}{m.chat_deleted && ', deleted by the user (kept for review)'}</Text>
      {m.answer && <><Caption1>Answer</Caption1><Body1 className={s.answer}>{m.answer}</Body1></>}
    </div>
  )
}

export default function MessageLogPage() {
  const s = { ...useAdminStyles(), ...useStyles() }
  const [days] = usePeriod()
  const [params, setParams] = useSearchParams()
  const users = useUsers()
  const [openId, setOpenId] = useState<number | null>(null)

  // Filters live in the address, so the People page can link here with ?user=12
  const userId = Number(params.get('user')) || undefined
  const status = (STATUSES as string[]).includes(params.get('status') ?? '') ? params.get('status') as MessageStatus : undefined
  const minSeverity = SEVERITIES.find((x) => x.value === params.get('severity'))?.value
  const maskedOnly = params.get('masked') === '1'
  const setFilter = (key: string, value: string | undefined) =>
    setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p }, { replace: true })

  const log = useMessageLog({ days, userId, status, minSeverity, maskedOnly })
  const rows = log.data?.pages.flatMap((page) => page.messages) ?? []
  const person = users.data?.users.find((u) => u.id === userId)

  return (
    <AdminPage title="Message log" actions={<PeriodPicker />} loading={log.isPending}
      error={log.isError ? log.error : undefined} onRetry={() => log.refetch()}>
      <Card className={s.card}>
        <div className={s.filters}>
          <Dropdown aria-label="Result" value={status ? STATUS_TEXT[status] : 'Any result'} selectedOptions={[status ?? '']}
            onOptionSelect={(_, d) => setFilter('status', d.optionValue || undefined)}>
            <Option value="">Any result</Option>
            {STATUSES.map((st) => <Option key={st} value={st}>{STATUS_TEXT[st] ?? st}</Option>)}
          </Dropdown>
          <Dropdown aria-label="Severity" value={SEVERITIES.find((x) => x.value === minSeverity)?.text ?? 'Any severity'}
            selectedOptions={[minSeverity ?? '']} onOptionSelect={(_, d) => setFilter('severity', d.optionValue || undefined)}>
            <Option value="">Any severity</Option>
            {SEVERITIES.map((x) => <Option key={x.value} value={x.value}>{x.text}</Option>)}
          </Dropdown>
          <Dropdown aria-label="Person" value={person ? person.full_name : 'Everyone'} selectedOptions={[userId ? String(userId) : '']}
            onOptionSelect={(_, d) => setFilter('user', d.optionValue || undefined)}>
            <Option value="">Everyone</Option>
            {(users.data?.users ?? []).map((u) => <Option key={u.id} value={String(u.id)} text={u.full_name}>{u.full_name} ({u.email})</Option>)}
          </Dropdown>
          <Switch label="Only with hidden data" checked={maskedOnly} onChange={(_, d) => setFilter('masked', d.checked ? '1' : undefined)} />
        </div>

        {rows.length === 0 ? <div className={s.empty}>No messages match these filters.</div> : (
          <div className={s.tableWrap}>
            <Table size="small" className={s.table} aria-label="Messages">
              <TableHeader>
                <TableRow>
                  <TableHeaderCell className={s.toggle} aria-label="Details" />
                  <TableHeaderCell>Time</TableHeaderCell>
                  <TableHeaderCell>Person</TableHeaderCell>
                  <TableHeaderCell>Question as sent</TableHeaderCell>
                  <TableHeaderCell>Result</TableHeaderCell>
                  <TableHeaderCell>Severity</TableHeaderCell>
                  <TableHeaderCell>Cost</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => {
                  const open = openId === m.id
                  return (
                    <Fragment key={m.id}>
                      <TableRow className={open ? `${s.row} ${s.open}` : s.row} onClick={() => setOpenId(open ? null : m.id)}>
                        <TableCell>
                          <Button appearance="transparent" size="small" aria-expanded={open}
                            aria-label={open ? 'Hide details' : 'Show details'}
                            icon={open ? <ChevronDown16Regular /> : <ChevronRight16Regular />} />
                        </TableCell>
                        <TableCell>{when(m.created_at)}</TableCell>
                        <TableCell>{m.user_email}</TableCell>
                        <TableCell><div className={s.question}><MaskedText text={m.masked_prompt} /></div></TableCell>
                        <TableCell><StatusBadge status={m.status} /></TableCell>
                        <TableCell><SeverityBadge severity={m.severity} /></TableCell>
                        <TableCell>{m.cost_usd == null ? '$0' : money(m.cost_usd)}</TableCell>
                      </TableRow>
                      {open && (
                        <TableRow className={s.open}>
                          <TableCell colSpan={7}><Detail m={m} /></TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <div className={s.footer}>
          <Caption1 className={s.muted}>Showing {count(rows.length)} {rows.length === 1 ? 'message' : 'messages'}</Caption1>
          {log.hasNextPage && (
            <Button onClick={() => log.fetchNextPage()} disabled={log.isFetchingNextPage}>
              {log.isFetchingNextPage ? 'Loading…' : 'Show more'}
            </Button>
          )}
        </div>
      </Card>
    </AdminPage>
  )
}
