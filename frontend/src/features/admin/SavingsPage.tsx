// /admin/savings: where the paid model's money goes, and what would cut it
import {
  Body1, Card, Divider, makeStyles, Subtitle1, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, tokens,
} from '@fluentui/react-components'
import { Lightbulb20Regular } from '@fluentui/react-icons'
import { Fragment } from 'react'
import { AdminPage } from './components/AdminPage'
import { Figure } from './components/Figure'
import { PeriodPicker } from './components/PeriodPicker'
import { useAdminStyles } from './components/styles'
import { count, money, percent } from './format'
import { useSavings } from './queries'
import { usePeriod } from './usePeriod'

const useStyles = makeStyles({
  tip: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'flex-start' },
  bulb: { color: tokens.colorPaletteMarigoldForeground1, flexShrink: 0, marginTop: '2px' },
})

export default function SavingsPage() {
  const s = { ...useAdminStyles(), ...useStyles() }
  const [days] = usePeriod()
  const savings = useSavings(days)
  const d = savings.data

  let content = null
  if (d) {
    const spent = Number(d.large_model_cost_usd)
    const cheaper = Number(d.cost_with_cheaper_model_usd)
    content = (
      <>
        <div className={s.figures}>
          <Figure label="Spent on the large model" value={spent} format={(n) => money(n, 2)} note={`last ${days} days`} />
          <Figure label={`Same questions on ${d.cheaper_model}`} value={cheaper} format={(n) => money(n, 2)}
            note={spent === 0 ? 'nothing spent yet'
              : cheaper < spent ? `${percent(spent - cheaper, spent)} less, if its answers are good enough`
                : 'no saving: it costs the same for these questions'}
            info="The same tokens priced at the cheaper model's price today. It doesn't check the answers would be as good." />
          <Figure label="Attacks stopped for $0" value={d.blocked_before_model} format={(n) => count(Math.round(n))}
            note="blocked before any model was asked" />
        </div>

        <Card className={s.card}>
          <Subtitle1 as="h2">What would cut the bill</Subtitle1>
          {d.tips.length === 0 && <Body1 className={s.muted}>Nothing stands out for this period.</Body1>}
          {d.tips.map((tip, i) => (
            <Fragment key={tip}>
              {i > 0 && <Divider />}
              <div className={s.tip}><Lightbulb20Regular className={s.bulb} /><Body1>{tip}</Body1></div>
            </Fragment>
          ))}
        </Card>

        <div className={s.twoEqual}>
          <Card className={s.card}>
            <Subtitle1 as="h2">Why questions went to the large model</Subtitle1>
            {d.by_route_reason.length === 0 ? <div className={s.empty}>No large-model answers in this period.</div> : (
              <div className={s.tableWrap}>
                <Table size="small" className={s.smallTable} aria-label="Large model cost by routing reason">
                  <TableHeader><TableRow>
                    <TableHeaderCell>Reason</TableHeaderCell><TableHeaderCell>Messages</TableHeaderCell>
                    <TableHeaderCell>Cost</TableHeaderCell><TableHeaderCell>Share</TableHeaderCell>
                  </TableRow></TableHeader>
                  <TableBody>
                    {d.by_route_reason.map((r) => (
                      <TableRow key={r.reason}>
                        <TableCell>{r.reason}</TableCell>
                        <TableCell>{count(r.messages)}</TableCell>
                        <TableCell>{money(r.cost_usd)}</TableCell>
                        <TableCell>{percent(Number(r.cost_usd), spent)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {d.fallback_messages > 0 && (
              <Body1 className={s.muted}>
                {count(d.fallback_messages)} answers went to the large model because the small one failed ({money(d.fallback_cost_usd)}).
              </Body1>
            )}
          </Card>
          <Card className={s.card}>
            <Subtitle1 as="h2">Who uses the large model most</Subtitle1>
            {d.heavy_users.length === 0 ? <div className={s.empty}>Nobody yet.</div> : (
              <div className={s.tableWrap}>
                <Table size="small" className={s.smallTable} aria-label="Heaviest large-model users">
                  <TableHeader><TableRow>
                    <TableHeaderCell>Person</TableHeaderCell><TableHeaderCell>Messages</TableHeaderCell><TableHeaderCell>Share</TableHeaderCell>
                  </TableRow></TableHeader>
                  <TableBody>
                    {d.heavy_users.map((u) => (
                      <TableRow key={u.user_id}>
                        <TableCell className={s.nowrap}>{u.email}</TableCell>
                        <TableCell>{count(u.large_model_messages)}</TableCell>
                        <TableCell>{Math.round(u.share_of_cost * 100)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </div>
      </>
    )
  }

  return (
    <AdminPage title="Savings" actions={<PeriodPicker />} loading={savings.isPending}
      error={savings.isError ? savings.error : undefined} onRetry={() => savings.refetch()}>
      {content}
    </AdminPage>
  )
}
