// /admin: the headline numbers for the period, answered vs blocked per day, and which models answered
import { Caption1, Card, MessageBar, MessageBarBody, Subtitle1, tokens } from '@fluentui/react-components'
import { DonutChart, ResponsiveContainer, VerticalStackedBarChart } from '@fluentui/react-charts'
import { Slide } from '@fluentui/react-motion-components-preview'
import { StaggerIn } from '../../shared/motion/StaggerIn'
import { AdminPage } from './components/AdminPage'
import { Figure } from './components/Figure'
import { PeriodPicker } from './components/PeriodPicker'
import { useAdminStyles } from './components/styles'
import { count, money, percent } from './format'
import { useOverview } from './queries'
import { usePeriod } from './usePeriod'

const SMALL = tokens.colorBrandBackground
const LARGE = tokens.colorPaletteMarigoldBackground3
const BLOCKED = tokens.colorPaletteRedBackground3

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function OverviewPage() {
  const s = useAdminStyles()
  const [days] = usePeriod()
  const overview = useOverview(days)
  const data = overview.data

  let content = null
  if (data) {
    const t = data.totals
    const blocked = t.blocked_input + t.blocked_output
    const answeredByModel = data.by_model.reduce((sum, m) => sum + m.messages, 0)
    const freeAnswers = data.by_model.filter((m) => !m.model.startsWith('gemini')).reduce((sum, m) => sum + m.messages, 0)

    const perDay = data.by_day.map((d) => ({
      xAxisPoint: dayLabel(d.day),
      chartData: [
        { legend: 'Allowed', data: d.messages - d.blocked, color: SMALL },
        { legend: 'Blocked', data: d.blocked, color: BLOCKED },
      ],
    }))
    const mix = {
      chartTitle: 'Answers by model',
      chartData: [
        { legend: 'Small model', data: freeAnswers, color: SMALL },
        { legend: 'Large model', data: answeredByModel - freeAnswers, color: LARGE },
      ].filter((slice) => slice.data > 0),
    }

    content = (
      <>
        {t.unpriced > 0 && (
          <MessageBar intent="warning">
            <MessageBarBody>{count(t.unpriced)} answers came from a model with no known price, so the cost below is too low.</MessageBarBody>
          </MessageBar>
        )}
        <div className={s.figures4}>
          <StaggerIn itemDelay={80}>
            <Slide outY="12px"><div><Figure label="Messages" value={t.messages} format={(n) => count(Math.round(n))}
              note={`from ${count(t.active_users)} ${t.active_users === 1 ? 'person' : 'people'}`} /></div></Slide>
            <Slide outY="12px"><div><Figure label="Blocked" value={blocked} format={(n) => count(Math.round(n))}
              note={`${count(t.blocked_input)} before any model was paid`}
              info="Questions stopped by the attack check, plus answers stopped by the answer check." /></div></Slide>
            <Slide outY="12px"><div><Figure label="Personal data hidden" value={t.masked} format={(n) => count(Math.round(n))}
              note="questions masked before sending" /></div></Slide>
            <Slide outY="12px"><div><Figure label="Model cost" value={Number(t.cost_usd)} format={(n) => money(n, 2)}
              note={`${percent(freeAnswers, answeredByModel)} of answers were free`}
              info="Each answer is priced when it is saved, at that day's price for the model that answered. The small model is free." /></div></Slide>
          </StaggerIn>
        </div>
        <div className={s.twoCols}>
          <Card className={s.card}>
            <Subtitle1 as="h2">Messages per day</Subtitle1>
            {perDay.length
              ? <ResponsiveContainer height={280}>
                  <VerticalStackedBarChart data={perDay} barWidth="auto" chartTitle="Answered and blocked messages per day" />
                </ResponsiveContainer>
              : <div className={s.empty}>No messages in this period.</div>}
          </Card>
          <Card className={s.card}>
            <Subtitle1 as="h2">Model mix</Subtitle1>
            {mix.chartData.length
              ? <ResponsiveContainer height={240}>
                  <DonutChart data={mix} innerRadius={58} valueInsideDonut={count(answeredByModel)} />
                </ResponsiveContainer>
              : <div className={s.empty}>No answers in this period.</div>}
            <Caption1 className={s.muted}>
              {t.avg_latency_ms != null && `Average answer time ${(t.avg_latency_ms / 1000).toFixed(1)} s. `}
              {count(t.prompt_tokens + t.completion_tokens)} tokens used.
            </Caption1>
          </Card>
        </div>
      </>
    )
  }

  return (
    <AdminPage title="Overview" actions={<PeriodPicker />} loading={overview.isPending}
      error={overview.isError ? overview.error : undefined} onRetry={() => overview.refetch()}>
      {content}
    </AdminPage>
  )
}
