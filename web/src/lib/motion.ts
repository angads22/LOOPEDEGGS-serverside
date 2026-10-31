import type { Transition } from "motion/react"

// Shared motion tokens — UI/UX Pro Max "Standard" motion tier (300–450 ms,
// gentle overshoot). Springs give the soft, organic settle; exits run faster
// than entrances. Use these instead of one-off durations.
export const springs = {
  gentle: { type: "spring", stiffness: 120, damping: 18, mass: 0.9 },
  settle: { type: "spring", stiffness: 260, damping: 24 },
  pop: { type: "spring", stiffness: 380, damping: 22 },
} satisfies Record<string, Transition>

export const durations = { exit: 0.16, base: 0.4, slow: 0.8 }
export const easeOut = [0.22, 1, 0.36, 1] as const
