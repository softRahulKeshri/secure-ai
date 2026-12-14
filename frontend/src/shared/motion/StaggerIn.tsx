import { Stagger } from '@fluentui/react-motion-components-preview'
import type { ReactNode } from 'react'
import { useReducedMotion } from './useReducedMotion'

// Brings children in one after another. With reduced motion they all appear at once:
// Fluent shortens each animation to 1 ms but would still keep the gap between items.
export function StaggerIn({ children, itemDelay }: { children: ReactNode; itemDelay: number }) {
  const reduced = useReducedMotion()
  return reduced ? <>{children}</> : <Stagger.In itemDelay={itemDelay}>{children}</Stagger.In>
}
