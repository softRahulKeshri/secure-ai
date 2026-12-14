// The six things AI Dome does with every question, drawn as a row of steps.
// Used on the sign-in panel now (looping), and in the chat while a question is checked (F4).
import { Caption1, makeStyles, mergeClasses, motionTokens, Spinner, tokens } from '@fluentui/react-components'
import { Fade, Scale, Stagger } from '@fluentui/react-motion-components-preview'
import { Checkmark12Filled } from '@fluentui/react-icons'
import { useEffect, useState } from 'react'
import { GATEWAY_STEPS } from './steps'
import { useReducedMotion } from './useReducedMotion'


const NARROW = '@media (max-width: 599px)'

const useStyles = makeStyles({
  row: { display: 'flex', alignItems: 'flex-start' },
  step: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '76px', flexShrink: 0, textAlign: 'center',
    [NARROW]: { width: 'auto' },
  },
  dot: {
    width: '40px', height: '40px', borderRadius: tokens.borderRadiusCircular, display: 'grid', placeItems: 'center',
    position: 'relative', backgroundColor: tokens.colorNeutralBackground1, color: tokens.colorNeutralForeground3,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    transitionProperty: 'background-color, color, border-color, box-shadow',
    transitionDuration: `${motionTokens.durationNormal}ms`, transitionTimingFunction: motionTokens.curveEasyEase,
  },
  active: {
    backgroundColor: tokens.colorBrandBackground2, color: tokens.colorBrandForeground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorBrandStroke1}`, boxShadow: tokens.shadow8,
  },
  done: {
    backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorBrandBackground}`,
  },
  tick: {
    position: 'absolute', right: '-2px', bottom: '-2px', width: '16px', height: '16px', borderRadius: tokens.borderRadiusCircular,
    display: 'grid', placeItems: 'center', backgroundColor: tokens.colorPaletteGreenBackground3,
    color: tokens.colorNeutralForegroundOnBrand, border: `2px solid ${tokens.colorNeutralBackground1}`,
  },
  line: {
    flex: 1, height: '2px', marginTop: '19px', minWidth: '12px', position: 'relative', overflow: 'hidden',
    backgroundColor: tokens.colorNeutralStroke2,
    [NARROW]: { minWidth: '6px' },
  },
  fill: {
    position: 'absolute', inset: 0, backgroundColor: tokens.colorBrandBackground, transformOrigin: 'left', transform: 'scaleX(0)',
    transitionProperty: 'transform', transitionDuration: `${motionTokens.durationSlow}ms`,
    transitionTimingFunction: motionTokens.curveDecelerateMid,
  },
  fillOn: { transform: 'scaleX(1)' },
  // Phones: icons only. The words stay for screen readers.
  label: {
    color: tokens.colorNeutralForeground2,
    [NARROW]: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' },
  },
  labelOn: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightSemibold },
})

// `at` is the step in progress; steps before it are done. at = 6 means all done.
export function GatewaySteps({ at }: { at: number }) {
  const s = useStyles()
  return (
    <div className={s.row}>
      <Stagger.In itemDelay={70}>
        {GATEWAY_STEPS.flatMap((step, i) => {
          const state = i < at ? 'done' : i === at ? 'active' : 'todo'
          const node = (
            <Scale key={`step${i}`} outScale={0.85}>
              <div className={s.step}>
                <div className={mergeClasses(s.dot, state === 'active' && s.active, state === 'done' && s.done)}>
                  {state === 'active' && i > 0 ? <Spinner size="tiny" /> : step.icon}
                  {state === 'done' && <span className={s.tick}><Checkmark12Filled /></span>}
                </div>
                <Caption1 className={mergeClasses(s.label, state !== 'todo' && s.labelOn)}>{step.label}</Caption1>
              </div>
            </Scale>
          )
          if (i === GATEWAY_STEPS.length - 1) return [node]
          return [node, (
            <Fade key={`line${i}`}>
              <div className={s.line}><div className={mergeClasses(s.fill, i < at && s.fillOn)} /></div>
            </Fade>
          )]
        })}
      </Stagger.In>
    </div>
  )
}

// Plays the steps on a loop. With reduced motion it simply shows every step done.
export function LoopingGatewaySteps() {
  const reduced = useReducedMotion()
  const total = GATEWAY_STEPS.length
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (reduced) return
    const timer = setInterval(() => setAt((a) => (a >= total + 2 ? 0 : a + 1)), 900) // pause on "all done"
    return () => clearInterval(timer)
  }, [reduced, total])
  return <GatewaySteps at={reduced ? total : Math.min(at, total)} />
}
