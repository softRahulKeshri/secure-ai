import { CalendarLtr20Regular } from '@fluentui/react-icons'
import { PickerMenu } from '../../../shared/components/PickerMenu'
import { PERIODS, usePeriod } from '../usePeriod'

const CHOICES = PERIODS.map((d) => ({ value: String(d), label: `Last ${d} days`, short: `${d} days` }))

// "Last 30 days": drives every number on the page
export function PeriodPicker() {
  const [days, setDays] = usePeriod()
  return <PickerMenu name="Period" icon={CalendarLtr20Regular} value={String(days)} choices={CHOICES}
    onChange={(v) => setDays(Number(v))} />
}
