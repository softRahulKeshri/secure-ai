// Under each question: what AI Dome did with it, in a few plain badges. No scores (those are for admins).
import { Badge, makeStyles, tokens } from '@fluentui/react-components'
import { Scale } from '@fluentui/react-motion-components-preview'
import { StaggerIn } from '../../../shared/motion/StaggerIn'
import { Bot16Regular, EyeOff16Regular, ShieldCheckmark16Regular, ShieldDismiss16Regular } from '@fluentui/react-icons'
import type { ReactElement } from 'react'
import type { Message } from '../../../api/types'
import { hiddenName, hiddenTypes, modelName } from '../../../shared/hiddenData'

const useStyles = makeStyles({
  trail: { display: 'flex', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap', justifyContent: 'flex-end' },
})

type Item = { icon: ReactElement; text: string; color: 'warning' | 'success' | 'informative' | 'danger' }


function itemsFor(message: Message): Item[] {
  const items: Item[] = hiddenTypes(message.question).map((type) => (
    { icon: <EyeOff16Regular />, text: `${hiddenName(type)} hidden`, color: 'warning' }))
  if (message.status === 'answered') {
    items.push({ icon: <ShieldCheckmark16Regular />, text: 'No attack found', color: 'success' })
  } else if (message.status === 'blocked') {
    items.push({ icon: <ShieldDismiss16Regular />, text: 'Blocked', color: 'danger' })
  }
  const model = modelName(message.model)
  if (model && message.status === 'answered') items.push({ icon: <Bot16Regular />, text: model, color: 'informative' })
  return items
}

export function CheckTrail({ message, fresh = false }: { message: Message; fresh?: boolean }) {
  const s = useStyles()
  const badges = itemsFor(message).map((item) => (
    <Badge key={item.text} appearance="tint" shape="rounded" color={item.color} icon={item.icon}>{item.text}</Badge>
  ))
  return (
    <div className={s.trail} role="list" aria-label="What AI Dome did with this question">
      {fresh
        ? <StaggerIn itemDelay={90}>{badges.map((b) => <Scale key={b.key} outScale={0.8}><span role="listitem">{b}</span></Scale>)}</StaggerIn>
        : badges.map((b) => <span key={b.key} role="listitem">{b}</span>)}
    </div>
  )
}
