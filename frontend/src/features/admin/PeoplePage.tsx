// /admin/people: usage per person for the period. Click a person to see their messages.
import {
  Avatar, Card, CounterBadge, Link, Table, TableBody, TableCell, TableCellLayout, TableHeader, TableHeaderCell, TableRow, Tooltip,
} from '@fluentui/react-components'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { UserUsage } from '../../api/types'
import { AdminPage } from './components/AdminPage'
import { PeriodPicker } from './components/PeriodPicker'
import { useAdminStyles } from './components/styles'
import { count, money, when } from './format'
import { useUsage } from './queries'
import { usePeriod } from './usePeriod'

type Column = { key: keyof UserUsage; label: string; numeric?: boolean }
const COLUMNS: Column[] = [
  { key: 'full_name', label: 'Person' },
  { key: 'messages', label: 'Messages', numeric: true },
  { key: 'blocked', label: 'Blocked', numeric: true },
  { key: 'masked', label: 'Data hidden', numeric: true },
  { key: 'large_model', label: 'Small / Large', numeric: true },
  { key: 'cost_usd', label: 'Cost', numeric: true },
  { key: 'last_active', label: 'Last active' },
]

// Worth a look: several blocked messages, and a real share of what they sent
const unusual = (u: UserUsage) => u.blocked >= 5 && u.blocked / Math.max(u.messages, 1) >= 0.2

function compare(a: UserUsage, b: UserUsage, key: keyof UserUsage): number {
  const x = a[key] ?? ''
  const y = b[key] ?? ''
  if (key === 'cost_usd') return Number(x) - Number(y)
  if (typeof x === 'number' && typeof y === 'number') return x - y
  return String(x).localeCompare(String(y))
}

export default function PeoplePage() {
  const s = useAdminStyles()
  const navigate = useNavigate()
  const [days] = usePeriod()
  const usage = useUsage(days)
  const [sort, setSort] = useState<{ key: keyof UserUsage; dir: 'ascending' | 'descending' }>({ key: 'messages', dir: 'descending' })

  const rows = useMemo(() => {
    const list = [...(usage.data?.users ?? [])].sort((a, b) => compare(a, b, sort.key))
    return sort.dir === 'descending' ? list.reverse() : list
  }, [usage.data, sort])

  const sortBy = (key: keyof UserUsage) =>
    setSort((cur) => ({ key, dir: cur.key === key && cur.dir === 'descending' ? 'ascending' : 'descending' }))
  const openLog = (id: number) => navigate(`/admin/messages?days=${days}&user=${id}`)

  return (
    <AdminPage title="People" actions={<PeriodPicker />} loading={usage.isPending}
      error={usage.isError ? usage.error : undefined} onRetry={() => usage.refetch()}>
      <Card className={s.card}>
        {rows.length === 0 ? <div className={s.empty}>Nobody sent a message in this period.</div> : (
          <div className={s.tableWrap}>
            <Table sortable size="small" className={s.table} aria-label="Usage per person">
              <TableHeader>
                <TableRow>
                  {COLUMNS.map((c) => (
                    <TableHeaderCell key={c.key} onClick={() => sortBy(c.key)}
                      sortDirection={sort.key === c.key ? sort.dir : undefined}>
                      {c.label}
                    </TableHeaderCell>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((u) => (
                  <TableRow key={u.user_id}>
                    <TableCell>
                      <TableCellLayout media={<Avatar name={u.full_name} color="colorful" size={28} />} description={u.email}>
                        <Link onClick={() => openLog(u.user_id)}>{u.full_name}</Link>
                      </TableCellLayout>
                    </TableCell>
                    <TableCell>{count(u.messages)}</TableCell>
                    <TableCell>
                      {unusual(u)
                        ? <Tooltip content="An unusual number of blocked messages" relationship="description">
                            <CounterBadge count={u.blocked} color="danger" overflowCount={999} />
                          </Tooltip>
                        : count(u.blocked)}
                    </TableCell>
                    <TableCell>{count(u.masked)}</TableCell>
                    <TableCell>{count(u.small_model)} / {count(u.large_model)}</TableCell>
                    <TableCell><b>{money(u.cost_usd)}</b></TableCell>
                    <TableCell>{when(u.last_active)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </AdminPage>
  )
}
