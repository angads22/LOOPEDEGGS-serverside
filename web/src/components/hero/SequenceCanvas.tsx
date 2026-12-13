import { useEffect, useRef } from "react"
import { useMotionValueEvent, type MotionValue } from "motion/react"

import manifest from "@/hero-sequence.json"
import { clamp01, phoneBack } from "./timeline"

/*
  The hero's scroll story as still frames, for devices the live 3D model is too much for:
  no GPU, or one that drew it too slowly (sections/Hero.tsx decides). The frames are the
  site's own 3D model, rendered at evenly spaced points of the story by
  scripts/hero-frames.mjs, and the frame for the scroll position is drawn on a <canvas>.

  Each frame is the picture the hero's poster is (same size, same camera), so the canvas
  takes the poster's CSS (.hero-poster in index.css) and sits exactly where the poster
  does: the first frame replaces it without a jump. On phones the live camera also backs
  off as the incubator opens up; --hero-back tells the CSS how far.
*/

/** Scroll progress (0..1) → frame index: the frames are evenly spaced over the whole story */
export const frameFor = (p: number) => Math.round(clamp01(p) * (manifest.frames - 1))

export default function SequenceCanvas({
  progress,
  staticPose,
  small,
  onShown,
}: {
  progress: MotionValue<number>
  /** reduced motion: one fixed frame, and only that one is fetched */
  staticPose?: number
  /** phones: the smaller set of frames */
  small: boolean
  /** called once a frame is on the canvas */
  onShown?: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const images = useRef<(HTMLImageElement | undefined)[]>([])
  const shown = useRef(-1)
  const want = useRef(frameFor(staticPose ?? progress.get()))
  const raf = useRef(0)
  const told = useRef(false)
  const size = small ? manifest.small : manifest.large

  // Draw the wanted frame, or the nearest one that has arrived so far
  const draw = (target: number) => {
    want.current = target
    const c = canvas.current
    if (!c) return
    let index = -1
    for (let d = 0; d < manifest.frames && index < 0; d++) {
      if (images.current[target - d]) index = target - d
      else if (images.current[target + d]) index = target + d
    }
    const img = images.current[index]
    if (!img || index === shown.current) return
    const ctx = c.getContext("2d", { alpha: false })
    if (!ctx) return
    shown.current = index
    ctx.drawImage(img, 0, 0, c.width, c.height)
    c.dataset.frame = String(index)
    if (!told.current) {
      told.current = true
      onShown?.()
    }
  }

  const pose = (p: number) => {
    canvas.current?.style.setProperty("--hero-back", phoneBack(clamp01(p)).toFixed(4))
    draw(frameFor(p))
  }

  // Fetch the frame that is wanted now, then the rest from coarse to fine: every eighth
  // frame, every fourth, every second, then all. The story scrubs after the first few
  // dozen kilobytes and sharpens in time as the others arrive. Six at a time.
  useEffect(() => {
    const dir = `${manifest.base}/${small ? "small" : "large"}`
    const url = (i: number) => `${dir}/${String(i + 1).padStart(3, "0")}.webp`
    const first = want.current
    const rank = (i: number) => (i === first ? 0 : i % 8 === 0 ? 1 : i % 4 === 0 ? 2 : i % 2 === 0 ? 3 : 4)
    const all = staticPose != null ? [first] : Array.from({ length: manifest.frames }, (_, i) => i)
    const queue = all.sort((a, b) => rank(a) - rank(b) || a - b)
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
    pose(staticPose ?? progress.get())
    pump()
    return () => {
      alive = false
      cancelAnimationFrame(raf.current)
    }
    // the hero decides `small` and `staticPose` before it mounts this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useMotionValueEvent(progress, "change", (p) => {
    if (staticPose != null) return
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => pose(p))
  })

  return <canvas ref={canvas} width={size.w} height={size.h} className="hero-poster" />
}
