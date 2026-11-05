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

/** White perforated egg tray: a lattice of square holes in matte white plastic, as in
 *  the prototype. The holes are painted, not cut (the tray's inside is right underneath,
 *  so real holes would show the same thing and cost a second draw of the whole disc):
 *  each is a dark cavity with its far wall lit, and the bump map gives the lattice's
 *  edges their depth under the key light. The shading real parts leave on each other
 *  is painted in too, since it never moves relative to the tray: a darkening at the
 *  wall, under the spokes and the hub, and under each egg. `eggs` are the eggs' centres
 *  as fractions of the tray's radius, `egg` an egg's half-width in the same units. */
export function meshFloorTextures({ eggs, egg, spokes, hub }: { eggs: [number, number][]; egg: number; spokes: number; hub: number }) {
  const S = 1024
  const R = S / 2
  const { c, ctx } = canvas(S, S)
  ctx.fillStyle = "#EEF0EA"
  ctx.fillRect(0, 0, S, S)
  const height = canvas(S, S)
  height.ctx.fillStyle = "rgb(255,255,255)"
  height.ctx.fillRect(0, 0, S, S)
  const pitch = 36
  const bar = 12
  const hole = pitch - bar
  for (let y = 0; y < S; y += pitch) {
    for (let x = 0; x < S; x += pitch) {
      const hx = x + bar / 2
      const hy = y + bar / 2
      // the hole: the white tray bed showing through below, in the lattice's shade, its
      // far wall lit and its near wall in shadow
      ctx.fillStyle = "#A8AEA8"
      ctx.fillRect(hx, hy, hole, hole)
      ctx.fillStyle = "#C8CEC7"
      ctx.fillRect(hx, hy, hole, 6)
      ctx.fillStyle = "#858B85"
      ctx.fillRect(hx, hy + hole - 4, hole, 4)
      height.ctx.fillStyle = "rgb(150,150,150)"
      height.ctx.fillRect(hx - 1, hy - 1, hole + 2, hole + 2)
      height.ctx.fillStyle = "rgb(40,40,40)"
      height.ctx.fillRect(hx + 1, hy + 1, hole - 2, hole - 2)
    }
  }
  // ambient shading, multiplied over the print
  ctx.globalCompositeOperation = "multiply"
  const edge = ctx.createRadialGradient(R, R, 0, R, R, R)
  edge.addColorStop(0, "#ffffff")
  edge.addColorStop(0.84, "#ffffff")
  edge.addColorStop(1, "#8a8a8a")
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, S, S)
  const ring = ctx.createRadialGradient(R, R, hub * R * 0.6, R, R, hub * R * 1.6)
  ring.addColorStop(0, "#d8d8d8")
  ring.addColorStop(0.4, "#c8c8c8")
  ring.addColorStop(1, "#ffffff")
  ctx.fillStyle = ring
  ctx.fillRect(0, 0, S, S)
  ctx.strokeStyle = "#000000"
  ctx.lineCap = "round"
  for (const w of [34, 24, 16, 10]) {
    ctx.globalAlpha = 0.045
    ctx.lineWidth = w
    ctx.beginPath()
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2
      ctx.moveTo(R + Math.cos(a) * hub * R, R + Math.sin(a) * hub * R)
      ctx.lineTo(R + Math.cos(a) * R, R + Math.sin(a) * R)
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  // the eggs lie along the ring, so their shade is an ellipse along the tangent
  for (const [x, z] of eggs) {
    const r = egg * R * 1.3
    ctx.save()
    ctx.translate(R + x * R, R + z * R)
    ctx.rotate(Math.atan2(z, x) + Math.PI / 2)
    ctx.scale(1.55, 1)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, "rgba(0,0,0,0.6)")
    g.addColorStop(0.45, "rgba(0,0,0,0.26)")
    g.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = g
    ctx.fillRect(-r, -r, r * 2, r * 2)
    ctx.restore()
  }
  return { map: finish(c), bump: finish(height.c, false) }
}

/** Uneven grain for a roughness map: the flow marks and faint scuffs of a moulded plastic
 *  shell, so its highlights aren't perfectly even (grey level scales the roughness).
 *  Blotches are drawn at the wrapped offsets too, so the texture tiles without seams. */
export function grainTexture() {
  const S = 256
  const { c, ctx } = canvas(S, S)
  ctx.fillStyle = "rgb(205,205,205)"
  ctx.fillRect(0, 0, S, S)
  let seed = 3
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S
    const y = rnd() * S
    const r = 20 + rnd() * 60
    const v = rnd() < 0.5 ? 165 : 238
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        g.addColorStop(0, `rgba(${v},${v},${v},0.5)`)
        g.addColorStop(1, `rgba(${v},${v},${v},0)`)
        ctx.fillStyle = g
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }
  const img = ctx.getImageData(0, 0, S, S)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.max(0, Math.min(255, img.data[i] + (rnd() - 0.5) * 26))
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  const tex = finish(c, false)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 3)
  return tex
}

/** The control panel: a navy printed label with yellow trim, LCD, four buttons and
 *  printed instructions. Drawn three times, in layers the material reads differently:
 *  "color" is the print, "finish" a roughness map (glossy laminate, glass over the LCD)
 *  and "glow" an emissive map (the LCD's backlight). */
type PanelLayer = "color" | "finish" | "glow"
function drawPanel(ctx: CanvasRenderingContext2D, layer: PanelLayer, reading: string, sub: string) {
  const W = 1024
  const H = 600
  ctx.clearRect(0, 0, W, H)
  // the laminated label (roughness: 70/255 ≈ 0.27); nothing glows but the LCD
  ctx.fillStyle = layer === "color" ? "#F2C21A" : layer === "finish" ? "rgb(70,70,70)" : "#000000"
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, 230)
  ctx.fill()
  if (layer !== "glow") {
    ctx.fillStyle = layer === "color" ? "#1D2D74" : "rgb(78,78,78)"
    ctx.beginPath()
    ctx.roundRect(14, 14, W - 28, H - 28, 216)
    ctx.fill()
  }

  // LCD: a glass window (roughness 0.1) with a pale blue backlight
  ctx.fillStyle = layer === "color" ? "#BFD6E6" : layer === "finish" ? "rgb(26,26,26)" : "#86AFCB"
  ctx.beginPath()
  ctx.roundRect(372, 92, 280, 124, 12)
  ctx.fill()
  if (layer !== "finish") {
    ctx.fillStyle = layer === "color" ? "#13233A" : "#1A2A3A"
    ctx.font = "bold 70px monospace"
    ctx.fillText(reading, 392, 178)
    ctx.font = "bold 30px monospace"
    ctx.fillText("°C", 572, 140)
    ctx.font = "bold 26px monospace"
    ctx.fillText(sub, 392, 206)
  }
  if (layer === "glow") return

  // four round rubber buttons (roughness 0.5)
  const glyphs = ["power", "gear", "plus", "minus"]
  glyphs.forEach((g, i) => {
    const cx = 402 + i * 74
    const cy = 282
    ctx.fillStyle = layer === "color" ? "#2B3F9E" : "rgb(128,128,128)"
    ctx.strokeStyle = layer === "color" ? "#E8EEF8" : "rgb(128,128,128)"
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (layer !== "color") return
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
  if (layer !== "color") return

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
}

export function panelTexture(reading = "37.5", sub = "55%  D07", layer: PanelLayer = "color") {
  const { c, ctx } = canvas(1024, 600)
  drawPanel(ctx, layer, reading, sub)
  return finish(c, layer !== "finish")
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

/** A studio softbox's face for the reflection environment: a hot centre falling off to
 *  the edges, so its reflection in glossy plastic is a graded highlight, not a rectangle. */
export function softboxTexture() {
  const S = 128
  const { c, ctx } = canvas(S, S)
  ctx.fillStyle = "#000000"
  ctx.fillRect(0, 0, S, S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, "rgba(255,255,255,1)")
  g.addColorStop(0.45, "rgba(255,255,255,0.85)")
  g.addColorStop(0.8, "rgba(255,255,255,0.3)")
  g.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const tex = finish(c, false)
  tex.anisotropy = 1
  return tex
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
