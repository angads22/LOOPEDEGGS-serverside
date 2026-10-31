import { useEffect, useRef } from "react"
import { useMotionValueEvent, type MotionValue } from "motion/react"

import manifest from "@/hero-sequence.json"
import { T, clamp01 } from "./timeline"

/*
  Scroll-scrubbed image sequence (the Apple-style "$8k scroll animation"): frames from
  AI-generated clips, drawn on a <canvas> as you scroll. Each clip plays during its
  chapter of the hero story and holds its last frame in between. Frames come from
  scripts/make-hero-sequence.sh; see HERO-SEQUENCE.md.
*/

const STORY = [T.open, T.scan, T.dud, T.close] as const

function windows(clips: number): (readonly [number, number])[] {
  if (clips === STORY.length) return [...STORY]
  const a = T.open[0]
  const w = (T.close[1] - a) / clips
  return Array.from({ length: clips }, (_, i) => [a + i * w, a + (i + 1) * w] as const)
}

/** Scroll progress (0..1) → frame index. */
export function frameFor(p: number) {
  const { frames, clipStarts } = manifest
  if (!frames) return 0
  const starts = clipStarts.length ? clipStarts : [0]
  const win = windows(starts.length)
  for (let i = 0; i < starts.length; i++) {
    const s = starts[i]
    const e = (i + 1 < starts.length ? starts[i + 1] : frames) - 1
    const [a, b] = win[i]
    if (p < a) return i === 0 ? 0 : s - 1 // hold the previous clip's last frame
    if (p <= b) return Math.round(s + (e - s) * clamp01((p - a) / (b - a)))
  }
  return frames - 1
}

export default function SequenceCanvas({ progress, staticPose }: { progress: MotionValue<number>; staticPose?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const images = useRef<(HTMLImageElement | undefined)[]>([])
  const shown = useRef(-1)
  const want = useRef(frameFor(clamp01(staticPose ?? progress.get())))
  const raf = useRef(0)

  // Draw the wanted frame, or the nearest one that has loaded so far
  const draw = (target: number) => {
    want.current = target
    const c = canvas.current
    if (!c || !c.width) return
    let index = -1
    for (let d = 0; d < manifest.frames && index < 0; d++) {
      if (images.current[target - d]) index = target - d
      else if (images.current[target + d]) index = target + d
    }
    const img = images.current[index]
    if (!img || index === shown.current) return
    shown.current = index
    const ctx = c.getContext("2d")
    if (!ctx) return
    // Fit the whole frame, then zoom in on the centred product while at least the middle
    // 56% (phones) or 80% (desktop) of the frame's width stays visible
    const iw = img.naturalWidth
    const ih = img.naturalHeight
    const keep = c.clientWidth < 768 ? 0.56 : 0.8
    const contain = Math.min(c.width / iw, c.height / ih)
    const s = Math.max(contain, Math.min(Math.max(c.width / iw, c.height / ih), c.width / (iw * keep)))
    const w = iw * s
    const h = ih * s
    const x = (c.width - w) / 2
    const y = (c.height - h) / 2
    ctx.globalCompositeOperation = "source-over"
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(img, x, y, w, h)
    // Feather the edges of what's visible so the footage melts into the page, not a hard box
    const x0 = Math.max(0, x)
    const x1 = Math.min(c.width, x + w)
    const y0 = Math.max(0, y)
    const y1 = Math.min(c.height, y + h)
    const edge = 0.07 * Math.max(x1 - x0, y1 - y0)
    ctx.globalCompositeOperation = "destination-in"
    for (const [a, b, horizontal] of [[x0, x1, true], [y0, y1, false]] as const) {
      const f = Math.min(0.12, edge / (b - a))
      const g = horizontal ? ctx.createLinearGradient(a, 0, b, 0) : ctx.createLinearGradient(0, a, 0, b)
      g.addColorStop(0, "rgba(0,0,0,0)")
      g.addColorStop(f, "#000")
      g.addColorStop(1 - f, "#000")
      g.addColorStop(1, "rgba(0,0,0,0)")
      ctx.fillStyle = g
      ctx.fillRect(0, 0, c.width, c.height)
    }
    ctx.globalCompositeOperation = "source-over"
    c.dataset.frame = String(index)
  }

  // Keep the canvas at device resolution
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      c.width = Math.round(c.clientWidth * dpr)
      c.height = Math.round(c.clientHeight * dpr)
      shown.current = -1
      draw(want.current)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(c)
    return () => ro.disconnect()
  }, [])

  // Preload: the current frame first, then the whole sequence, six at a time
  useEffect(() => {
    const size = window.innerWidth < 768 ? "m" : "d"
    const url = (i: number) => `${manifest.base}/${size}/${String(i + 1).padStart(4, "0")}.webp`
    const queue = [want.current, ...Array.from({ length: manifest.frames }, (_, i) => i).filter((i) => i !== want.current)]
    let alive = true
    let active = 0
    const pump = () => {
      while (alive && active < 6 && queue.length) {
        const i = queue.shift()!
        active++
        const img = new Image()
        img.decoding = "async"
        img.onload = img.onerror = () => {
          active--
          if (!alive) return
          if (img.naturalWidth) {
            images.current[i] = img
            draw(want.current)
          }
          pump()
        }
        img.src = url(i)
      }
    }
    pump()
    return () => {
      alive = false
    }
  }, [])

  useMotionValueEvent(progress, "change", (p) => {
    if (staticPose != null) return
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => draw(frameFor(clamp01(p))))
  })

  return <canvas ref={canvas} className="h-full w-full" />
}
