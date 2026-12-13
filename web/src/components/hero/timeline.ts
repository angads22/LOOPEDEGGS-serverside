// Scroll timeline for the hero product story. `p` is scroll progress 0..1 through
// the pinned hero. The 3D scene and the text panels both read these, so they stay in sync.

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export const T = {
  intro: [0, 0.16],
  open: [0.16, 0.3], // lid + dome lift into the exploded view
  scan: [0.42, 0.62], // camera candles each egg in turn
  dud: [0.65, 0.8], // the clear egg is flagged, then lifted out
  dudLift: [0.71, 0.79],
  close: [0.84, 0.95], // lid + dome come back down
  turn: [0.84, 1], // tray turns
} as const

export const EGG_COUNT = 8
export const DUD_INDEX = 1 // front-right of the tray, in clear view during the dud close-up

export type Stage = 0 | 1 | 2 | 3 | 4
export const stageOf = (p: number): Stage => (p < 0.17 ? 0 : p < 0.4 ? 1 : p < 0.64 ? 2 : p < 0.82 ? 3 : 4)

/** Which egg the camera is on (-1 = not scanning yet). */
export const scanOf = (p: number) => {
  if (p < T.scan[0]) return -1
  return Math.min(EGG_COUNT - 1, Math.floor(((p - T.scan[0]) / (T.scan[1] - T.scan[0])) * EGG_COUNT))
}

/** How far the lid/dome are lifted (0 closed, 1 fully exploded). */
export const liftOf = (p: number) => smoothstep(T.open[0], T.open[1], p) * (1 - smoothstep(T.close[0], T.close[1], p))

/** Phones: how far the camera stands back, from the incubator shut to opened up (1 is the
 *  desktop distance). The live camera (IncubatorCanvas) and the frame player (SequenceCanvas,
 *  through --hero-back in index.css) both read it, so the two frame the model alike. */
export const PHONE_BACK = [0.67, 0.98] as const
export const phoneBack = (p: number) => lerp(PHONE_BACK[0], PHONE_BACK[1], liftOf(p))
