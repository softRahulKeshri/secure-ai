/* Motion and visual pieces for AI Dome, built only from Fluent's motion components and tokens. */
import { useEffect, useRef, useState } from "react";
import { makeStyles, mergeClasses, tokens, Spinner, Caption1, Text } from "@fluentui/react-components";
import { Fade, Slide, Scale, Blur, Stagger } from "@fluentui/react-motion-components-preview";
import { motionTokens } from "@fluentui/react-motion";
import {
  EyeOff20Regular, ShieldTask20Regular, BranchFork20Regular, Sparkle20Regular, ShieldCheckmark20Regular,
  Checkmark12Filled, Chat20Regular,
} from "@fluentui/react-icons";

export const STEPS = [
  { icon: <Chat20Regular />, label: "Your question" },
  { icon: <EyeOff20Regular />, label: "Hide personal details" },
  { icon: <ShieldTask20Regular />, label: "Check for attacks" },
  { icon: <BranchFork20Regular />, label: "Pick the model" },
  { icon: <Sparkle20Regular />, label: "Write the answer" },
  { icon: <ShieldCheckmark20Regular />, label: "Check the answer" },
];

const useP = makeStyles({
  row: { display: "flex", alignItems: "flex-start" },
  step: { display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", width: "88px", flexShrink: 0, textAlign: "center" },
  dot: {
    width: "40px", height: "40px", borderRadius: tokens.borderRadiusCircular, display: "grid", placeItems: "center", position: "relative",
    backgroundColor: tokens.colorNeutralBackground1, color: tokens.colorNeutralForeground3,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    transitionProperty: "background-color, color, border-color, box-shadow",
    transitionDuration: `${motionTokens.durationNormal}ms`, transitionTimingFunction: motionTokens.curveEasyEase,
  },
  active: { backgroundColor: tokens.colorBrandBackground2, color: tokens.colorBrandForeground1, border: `1px solid ${tokens.colorBrandStroke1}`, boxShadow: tokens.shadow8 },
  done: { backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand, border: `1px solid ${tokens.colorBrandBackground}` },
  tick: { position: "absolute", right: "-2px", bottom: "-2px", width: "16px", height: "16px", borderRadius: "50%", display: "grid", placeItems: "center",
    backgroundColor: tokens.colorPaletteGreenBackground3, color: tokens.colorNeutralForegroundOnBrand, border: `2px solid ${tokens.colorNeutralBackground1}` },
  line: { flex: 1, height: "2px", marginTop: "19px", minWidth: "12px", backgroundColor: tokens.colorNeutralStroke2, position: "relative", overflow: "hidden" },
  fill: { position: "absolute", inset: 0, backgroundColor: tokens.colorBrandBackground, transformOrigin: "left", transform: "scaleX(0)",
    transitionProperty: "transform", transitionDuration: `${motionTokens.durationSlow}ms`, transitionTimingFunction: motionTokens.curveDecelerateMid },
  fillOn: { transform: "scaleX(1)" },
  label: { color: tokens.colorNeutralForeground2 },
  labelOn: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightSemibold },
});

/** The gateway as a row of steps. `at` = the step in progress; steps before it are done. */
export function Pipeline({ at, steps = STEPS, compact }: { at: number; steps?: typeof STEPS; compact?: boolean }) {
  const s = useP();
  return (
    <Stagger.In itemDelay={70}>
      {steps.flatMap((st, i) => {
        const state = i < at ? "done" : i === at ? "active" : "todo";
        const node = (
          <Scale key={`s${i}`} outScale={0.85}>
            <div className={s.step} style={compact ? { width: 76 } : undefined} aria-current={state === "active" ? "step" : undefined}>
              <div className={mergeClasses(s.dot, state === "active" && s.active, state === "done" && s.done)}>
                {state === "active" && i > 0 ? <Spinner size="tiny" /> : st.icon}
                {state === "done" && <span className={s.tick}><Checkmark12Filled /></span>}
              </div>
              <Caption1 className={mergeClasses(s.label, state !== "todo" && s.labelOn)}>{st.label}</Caption1>
            </div>
          </Scale>
        );
        if (i === steps.length - 1) return [node];
        return [node, (
          <Fade key={`l${i}`}>
            <div className={s.line}><div className={mergeClasses(s.fill, i < at && s.fillOn)} /></div>
          </Fade>
        )];
      })}
    </Stagger.In>
  );
}

export function PipelineRow(props: { at: number; compact?: boolean }) {
  const s = useP();
  return <div className={s.row} role="list" aria-label="What AI Dome does with your question"><Pipeline {...props} /></div>;
}

/** Plays the pipeline on a loop (sign-in panel). Stops on the last step when motion is reduced. */
export function LoopingPipeline() {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(reduced ? STEPS.length : 0);
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setAt((a) => (a >= STEPS.length + 2 ? 0 : a + 1)), 900);
    return () => clearInterval(t);
  }, [reduced]);
  return <PipelineRow at={Math.min(at, STEPS.length)} compact />;
}

/** The redaction moment: the raw value blurs away and the masked tag scales in. */
export function Redact({ raw, tag, masked }: { raw: string; tag: JSX.Element; masked: boolean }) {
  return (
    <span style={{ display: "inline-grid", verticalAlign: "middle" }}>
      <Blur visible={!masked} outRadius="6px" duration={motionTokens.durationGentle}>
        <span style={{ gridArea: "1/1" }}>{raw}</span>
      </Blur>
      <Scale visible={masked} outScale={0.6} duration={motionTokens.durationGentle} delay={120}>
        <span style={{ gridArea: "1/1", alignSelf: "center" }}>{tag}</span>
      </Scale>
    </span>
  );
}

/** Page entrance used for every route change. */
export function PageIn({ children, k }: { children: JSX.Element; k: string }) {
  return <Fade key={k} appear visible duration={motionTokens.durationGentle}><div style={{ height: "100%" }}>{children}</div></Fade>;
}

/** Slides content up into place on mount. */
export function Rise({ children, delay = 0 }: { children: JSX.Element; delay?: number }) {
  return <Slide appear visible outY="12px" delay={delay} duration={motionTokens.durationGentle} easing={motionTokens.curveDecelerateMid}>{children}</Slide>;
}

/** Counts a number up once on first show (admin figures). */
export function CountUp({ to, prefix = "", decimals = 0 }: { to: number; prefix?: string; decimals?: number }) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  const started = useRef(false);
  useEffect(() => {
    if (reduced || started.current) return;
    started.current = true;
    const t0 = performance.now(), dur = 900;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setV(to * (1 - Math.pow(1 - p, 3)));            // ease-out cubic
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, reduced]);
  return <Text style={{ fontVariantNumeric: "tabular-nums" }}>{prefix}{v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</Text>;
}

export function useReducedMotion() {
  const [r, setR] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const f = () => setR(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return r;
}
