import { Dropdown, makeStyles, Option } from '@fluentui/react-components'

// Fluent's default 250px minimum would push the page title off a phone screen
const useStyles = makeStyles({ picker: { minWidth: '140px', width: '140px' } })
import { PERIODS, usePeriod } from '../usePeriod'

const label = (d: number) => `Last ${d} days`

// "Last 30 days": drives every number on the page
export function PeriodPicker() {
  const s = useStyles()
  const [days, setDays] = usePeriod()
  return (
    <Dropdown className={s.picker} aria-label="Period" value={label(days)} selectedOptions={[String(days)]}
      onOptionSelect={(_, d) => setDays(Number(d.optionValue))}>
      {PERIODS.map((p) => <Option key={p} value={String(p)}>{label(p)}</Option>)}
    </Dropdown>
  )
}
