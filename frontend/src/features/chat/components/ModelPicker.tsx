import { Dropdown, Option } from '@fluentui/react-components'
import type { ModelChoice } from '../../../api/types'

const LABELS: Record<ModelChoice, string> = { auto: 'Auto', small: 'Small model', large: 'Large model' }

export function ModelPicker({ value, onChange }: { value: ModelChoice; onChange: (v: ModelChoice) => void }) {
  return (
    <Dropdown size="small" appearance="filled-lighter" aria-label="Model" value={LABELS[value]}
      selectedOptions={[value]} onOptionSelect={(_, d) => onChange(d.optionValue as ModelChoice)}>
      <Option value="auto" text={LABELS.auto}>Auto: picks the right model for each question</Option>
      <Option value="small" text={LABELS.small}>Small model: runs on our server, free</Option>
      <Option value="large" text={LABELS.large}>Large model: Gemini, for harder questions</Option>
    </Dropdown>
  )
}
