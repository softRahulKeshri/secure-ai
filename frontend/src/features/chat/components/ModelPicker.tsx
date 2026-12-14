import { BrainCircuit20Regular, Server20Regular, Sparkle20Regular } from '@fluentui/react-icons'
import type { ModelChoice } from '../../../api/types'
import { PickerMenu, type Choice } from '../../../shared/components/PickerMenu'

const CHOICES: Choice<ModelChoice>[] = [
  { value: 'auto', label: 'Auto', description: 'Picks the right model for each question', icon: Sparkle20Regular },
  { value: 'small', label: 'Small model', short: 'Small', description: 'Runs on our server, free', icon: Server20Regular },
  { value: 'large', label: 'Large model', short: 'Large', description: 'Gemini, for harder questions', icon: BrainCircuit20Regular },
]

export function ModelPicker({ value, onChange }: { value: ModelChoice; onChange: (v: ModelChoice) => void }) {
  return <PickerMenu name="Model" icon={Sparkle20Regular} value={value} choices={CHOICES} onChange={onChange} />
}
