// A question as it was sent: personal details show as tags, not as the real value
import { makeStyles, mergeClasses, motionTokens, Tag, tokens, Tooltip } from '@fluentui/react-components'
import { Scale } from '@fluentui/react-motion-components-preview'
import { EyeOff16Regular } from '@fluentui/react-icons'
import { useEffect, useState } from 'react'
import { useReducedMotion } from '../motion/useReducedMotion'
import { hiddenName, splitMarkers, typedValues } from '../hiddenData'

const SHOW_MS = 900 // how long the real value stays readable
const BLUR_MS = 350 // then it blurs away and the tag takes its place

const useStyles = makeStyles({
  tag: { verticalAlign: 'middle' },
  // The person's own value, marked as the part about to be hidden
  real: {
    backgroundColor: tokens.colorPaletteYellowBackground2, color: tokens.colorNeutralForeground1,
    borderRadius: tokens.borderRadiusSmall, padding: `0 ${tokens.spacingHorizontalXXS}`,
    boxShadow: `inset 0 -2px 0 ${tokens.colorPaletteMarigoldBorderActive}`,
    transitionProperty: 'filter, opacity', transitionDuration: `${BLUR_MS}ms`, transitionTimingFunction: motionTokens.curveEasyEase,
  },
  blurring: { filter: 'blur(5px)', opacity: 0.3 },
})

type Phase = 'real' | 'blurring' | 'hidden'

// `fresh`: the question just came back from the gateway. With `typed` (the question as typed, in the
// sender's own browser) each real value shows first, then blurs into its tag, so people see what was
// taken out. Without it, or with reduced motion, the tags simply pop in.
export function MaskedText({ text, fresh = false, typed }: { text: string; fresh?: boolean; typed?: string }) {
  const s = useStyles()
  const reduced = useReducedMotion()
  const values = fresh && typed && !reduced ? (typedValues(text, typed) ?? typedValues(text, typed.trim())) : null
  const [phase, setPhase] = useState<Phase>(values?.length ? 'real' : 'hidden')
  const animate = phase === 'real' // decided on the first render; both timers are set once

  useEffect(() => {
    if (!animate) return
    const blur = setTimeout(() => setPhase('blurring'), SHOW_MS)
    const hide = setTimeout(() => setPhase('hidden'), SHOW_MS + BLUR_MS)
    return () => { clearTimeout(blur); clearTimeout(hide) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once, on mount
  }, [])

  const parts = splitMarkers(text)
  const markerIndex = parts.map((_, i) => parts.slice(0, i).filter((p) => typeof p !== 'string').length)
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === 'string') return part
        const value = values?.[markerIndex[i] ?? 0]
        if (value !== undefined && phase !== 'hidden') {
          return <mark key={i} className={mergeClasses(s.real, phase === 'blurring' && s.blurring)}>{value}</mark>
        }
        const tag = (
          <Tooltip content="Hidden before your question was sent to a model" relationship="description">
            <Tag size="extra-small" appearance="brand" shape="rounded" icon={<EyeOff16Regular />} className={s.tag}>
              {hiddenName(part.type)}
            </Tag>
          </Tooltip>
        )
        return fresh
          ? <Scale key={i} appear visible outScale={0.6} duration={motionTokens.durationGentle}><span>{tag}</span></Scale>
          : <span key={i}>{tag}</span>
      })}
    </>
  )
}
