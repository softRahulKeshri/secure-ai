import { Badge } from '@fluentui/react-components'
import { STATUS_TEXT } from '../format'

const STATUS_COLOR = { answered: 'success', blocked_input: 'danger', blocked_output: 'danger', error: 'warning' } as const

export function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status as keyof typeof STATUS_COLOR] ?? 'informative'
  return <Badge appearance="tint" color={color}>{STATUS_TEXT[status] ?? status}</Badge>
}

// None is left plain; the rest get stronger colour as they get worse
export function SeverityBadge({ severity }: { severity: string }) {
  if (severity === 'none') return <Badge appearance="outline" color="informative">None</Badge>
  if (severity === 'low') return <Badge appearance="tint" color="warning">Low</Badge>
  if (severity === 'medium') return <Badge appearance="filled" color="warning">Medium</Badge>
  return <Badge appearance="filled" color="danger">High</Badge>
}
