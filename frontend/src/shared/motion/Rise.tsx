import { motionTokens } from '@fluentui/react-components'
import { Slide } from '@fluentui/react-motion-components-preview'
import type { ReactElement } from 'react'

// Slides content 12px up into place when it first appears. Fluent's Slide skips itself for
// people who asked for reduced motion.
export function Rise({ children, delay = 0 }: { children: ReactElement; delay?: number }) {
  return (
    <Slide appear visible outY="12px" delay={delay} duration={motionTokens.durationGentle}
      easing={motionTokens.curveDecelerateMid}>
      {children}
    </Slide>
  )
}
