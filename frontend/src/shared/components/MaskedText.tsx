// A question as it was sent: personal details show as tags, not as the real value
import { makeStyles, motionTokens, Tag, Tooltip } from '@fluentui/react-components'
import { Scale } from '@fluentui/react-motion-components-preview'
import { useReducedMotion } from '../motion/useReducedMotion'
import { EyeOff16Regular } from '@fluentui/react-icons'
import { hiddenName, splitMarkers } from '../hiddenData'

const useStyles = makeStyles({ tag: { verticalAlign: 'middle' } })

// `fresh`: the question just came back from the gateway, so the tags pop in to show what was taken out
export function MaskedText({ text, fresh = false }: { text: string; fresh?: boolean }) {
  const s = useStyles()
  const reduced = useReducedMotion()
  return (
    <>
      {splitMarkers(text).map((part, i) => {
        if (typeof part === 'string') return part
        const tag = (
          <Tooltip content="Hidden before your question left this page" relationship="description">
            <Tag size="extra-small" appearance="brand" shape="rounded" icon={<EyeOff16Regular />} className={s.tag}>
              {hiddenName(part.type)}
            </Tag>
          </Tooltip>
        )
        return fresh
          ? <Scale key={i} appear visible outScale={0.6} duration={motionTokens.durationGentle} delay={reduced ? 0 : 120}><span>{tag}</span></Scale>
          : <span key={i}>{tag}</span>
      })}
    </>
  )
}
