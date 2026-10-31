import * as THREE from "three"

// Procedural textures drawn on <canvas> at runtime: no image downloads, and
// nothing outside 'self' for the CSP. Modelled on the LifeLoop prototype photo.

function canvas(w: number, h: number) {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d")!
  return { c, ctx }
}

function finish(c: HTMLCanvasElement, color = true) {
  const tex = new THREE.CanvasTexture(c)
  if (color) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** White perforated egg floor (square mesh), as in the prototype. */
export function meshFloorTexture() {
  const { c, ctx } = canvas(1024, 1024)
  ctx.fillStyle = "#E7EAE5"
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.fillStyle = "#A9B0A8"
  const step = 22
  for (let y = 0; y < 1024; y += step) for (let x = 0; x < 1024; x += step) ctx.fillRect(x + 4, y + 4, 14, 14)
  return finish(c)
}

/** Navy control panel with yellow trim, LCD, four buttons and printed instructions. */
export function panelTexture(reading = "37.5", sub = "55%  D07") {
  const W = 1024
  const H = 600
  const { c, ctx } = canvas(W, H)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = "#F2C21A"
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, 230)
  ctx.fill()
  ctx.fillStyle = "#1D2D74"
  ctx.beginPath()
  ctx.roundRect(14, 14, W - 28, H - 28, 216)
  ctx.fill()

  // LCD
  ctx.fillStyle = "#BFD6E6"
  ctx.beginPath()
  ctx.roundRect(372, 92, 280, 124, 12)
  ctx.fill()
  ctx.fillStyle = "#13233A"
  ctx.font = "bold 70px monospace"
  ctx.fillText(reading, 392, 178)
  ctx.font = "bold 30px monospace"
  ctx.fillText("°C", 572, 140)
  ctx.font = "bold 26px monospace"
  ctx.fillText(sub, 392, 206)

  // four round buttons
  const glyphs = ["power", "gear", "plus", "minus"]
  glyphs.forEach((g, i) => {
    const cx = 402 + i * 74
    const cy = 282
    ctx.fillStyle = "#2B3F9E"
    ctx.strokeStyle = "#E8EEF8"
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = "#FFFFFF"
    ctx.lineWidth = 4
    ctx.beginPath()
    if (g === "plus" || g === "minus") {
      ctx.moveTo(cx - 10, cy)
      ctx.lineTo(cx + 10, cy)
      if (g === "plus") {
        ctx.moveTo(cx, cy - 10)
        ctx.lineTo(cx, cy + 10)
      }
    } else if (g === "power") {
      ctx.arc(cx, cy + 2, 10, -Math.PI * 0.3, Math.PI * 1.3)
      ctx.moveTo(cx, cy - 12)
      ctx.lineTo(cx, cy - 2)
    } else {
      ctx.arc(cx, cy, 9, 0, Math.PI * 2)
    }
    ctx.stroke()
  })

  // printed instruction lines (two columns), like the real panel
  ctx.fillStyle = "rgba(255,255,255,0.82)"
  const cols = [190, 560]
  cols.forEach((x0, ci) => {
    for (let r = 0; r < 3; r++) {
      const y = 352 + r * 40
      ctx.beginPath()
      ctx.arc(x0 - 14, y + 4, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(x0, y, 210 + ((r + ci) % 3) * 40, 9)
      ctx.fillRect(x0, y + 16, 120 + ((r * 2 + ci) % 3) * 30, 7)
    }
  })
  return finish(c)
}

/** Eggshell: warm off-white with soft mottling and fine brown speckles, like a real
 *  egg. One texture is shared; each egg tints it with its own material colour. The
 *  pattern is deterministic, so every build and the poster render match. */
export function eggShellTexture() {
  const S = 256
  const { c, ctx } = canvas(S, S)
  ctx.fillStyle = "#F6EFE3"
  ctx.fillRect(0, 0, S, S)
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 28; i++) {
    const x = rnd() * S
    const y = rnd() * S
    const r = 18 + rnd() * 42
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(150,105,65,${0.05 + rnd() * 0.07})`)
    g.addColorStop(1, "rgba(150,105,65,0)")
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 800; i++) {
    const x = rnd() * S
    const y = rnd() * S
    const r = 0.4 + rnd() * 1.1
    ctx.fillStyle = `rgba(115,75,40,${0.1 + rnd() * 0.3})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = finish(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** The hero background behind the model, painted here because the canvas is opaque: the
 *  page's ink colour (--ink) with the same faint green studio light the hero draws in
 *  CSS. The texture stands for the whole hero box (in percentages, like the CSS
 *  gradient) and <Backdrop> shows just the part under the canvas, so the glow runs on
 *  into the page without a seam. Keep in sync with the radial-gradient classes in
 *  sections/Hero.tsx: "stacked" is the phone layout, "side" the side-by-side one. */
export function backdropTexture(variant: "stacked" | "side") {
  const S = 512
  const { c, ctx } = canvas(S, S)
  ctx.fillStyle = "#0A130C"
  ctx.fillRect(0, 0, S, S)
  // CSS "ellipse RX RY at CX CY, rgba(124,194,90,A), transparent 70%"
  const [rx, ry, cx, cy, a] = variant === "side" ? [0.42, 0.48, 0.66, 0.58, 0.1] : [0.75, 0.36, 0.5, 0.38, 0.09]
  ctx.save()
  ctx.translate(cx * S, cy * S)
  ctx.scale(rx * S, ry * S)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, `rgba(124,194,90,${a})`)
  g.addColorStop(0.7, "rgba(124,194,90,0)")
  ctx.fillStyle = g
  ctx.fillRect(-3, -3, 6, 6)
  ctx.restore()
  return finish(c)
}

/** The incubator's contact shadow on the floor: a soft-edged black disc, drawn under the
 *  base (drei's ContactShadows clears its render target with the canvas clear colour,
 *  which on an opaque canvas tints its whole plane). `edge` is where the fade starts,
 *  as a fraction of the radius; the alpha carries the shape. */
export function contactShadowTexture(edge = 0.8) {
  const S = 256
  const { c, ctx } = canvas(S, S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, "rgba(0,0,0,1)")
  g.addColorStop(edge, "rgba(0,0,0,0.92)")
  g.addColorStop(edge + (1 - edge) * 0.45, "rgba(0,0,0,0.5)")
  g.addColorStop(edge + (1 - edge) * 0.75, "rgba(0,0,0,0.16)")
  g.addColorStop(1, "rgba(0,0,0,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  return finish(c, false)
}

/** Soft radial glow used behind a candled egg. */
export function haloTexture() {
  const { c, ctx } = canvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, "rgba(255,255,255,1)")
  g.addColorStop(0.35, "rgba(255,255,255,0.45)")
  g.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return finish(c, false)
}

/** Fine horizontal stripes used as a bump map: the layer lines of a 3D-printed part. */
export function layerLinesTexture() {
  const { c, ctx } = canvas(16, 256)
  for (let y = 0; y < 256; y++) {
    const v = y % 4 < 2 ? 150 : 110
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(0, y, 16, 1)
  }
  const tex = finish(c, false)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 3)
  return tex
}
