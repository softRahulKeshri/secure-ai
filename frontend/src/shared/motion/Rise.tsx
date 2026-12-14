import { motionTokens } from '@fluentui/react-components'
import { Slide } from '@fluentui/react-motion-components-preview'
import type { ReactElement } from 'react'
import { useReducedMotion } from './useReducedMotion'

// Slides content 12px up into place when it first appears. With reduced motion Fluent's Slide
// takes 1 ms, and the delay is dropped so the content shows at once.
export function Rise({ children, delay = 0 }: { children: ReactElement; delay?: number }) {
  const reduced = useReducedMotion()
  return (
    <Slide appear visible outY="12px" delay={reduced ? 0 : delay} duration={motionTokens.durationGentle}
      easing={motionTokens.curveDecelerateMid}>
      {children}
    </Slide>
  )
}
