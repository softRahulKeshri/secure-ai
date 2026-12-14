import {
  BranchFork20Regular, Chat20Regular, EyeOff20Regular, ShieldCheckmark20Regular, ShieldTask20Regular, Sparkle20Regular,
} from '@fluentui/react-icons'

// The six things AI Dome does with every question, in order
export const GATEWAY_STEPS = [
  { icon: <Chat20Regular />, label: 'Your question' },
  { icon: <EyeOff20Regular />, label: 'Hide personal details' },
  { icon: <ShieldTask20Regular />, label: 'Check for attacks' },
  { icon: <BranchFork20Regular />, label: 'Pick the model' },
  { icon: <Sparkle20Regular />, label: 'Write the answer' },
  { icon: <ShieldCheckmark20Regular />, label: 'Check the answer' },
]
