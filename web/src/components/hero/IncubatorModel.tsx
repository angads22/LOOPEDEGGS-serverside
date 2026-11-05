import { createContext, useContext, useMemo, useRef, type ReactNode } from "react"
import { useFrame } from "@react-three/fiber"
import { Billboard, Html } from "@react-three/drei"
import * as THREE from "three"
import type { MotionValue } from "motion/react"

import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"

import { cn } from "@/lib/utils"
import { nextTask } from "./env"
import { DUD_INDEX, EGG_COUNT, T, clamp01, lerp, liftOf, smoothstep, type Stage } from "./timeline"
import { eggShellTexture, grainTexture, haloTexture, layerLinesTexture, meshFloorTextures, panelTexture } from "./textures"

/*
  A procedural model of the LifeLoop prototype: green cylindrical base with a
  front port box, wide clear dome over a white mesh floor with dark spokes, and
  a green lid carrying the navy control panel and yellow cap. Proportions are
  taken from the prototype photo (units ≈ base radius).

  Each part is given the finish it has on the real thing, so they read as different
  materials: the base and the dud-removal port are LifeLoop's own 3D-printed parts,
  matte green with layer lines; the lid is glossy moulded plastic with slightly uneven
  highlights; the dome is clear acrylic with a ring of vent slots; the tray is matte
  white perforated plastic; the spokes are black plastic; the panel a laminated label
  with a backlit LCD; the camera an anodised metal module; and the foot ring rubber.
  Edges are filleted and parts shade each other, which is most of what separates a
  product from a CAD mock-up.
*/

// the prototype's green: cooler than the brand green on the page, as the real plastic is
const GREEN = "#2B7A3E"
const DARK = "#1F2523"
const BASE_H = 0.92
// the tray sits down inside the base, as on the real thing
const CUP = 0.1
const FLOOR_Y = BASE_H - CUP + 0.004
const DOME_Y = BASE_H + 0.002
// the dome ends in a short vertical collar the lid sits on
const COLLAR = 0.08
const LID_Y = DOME_Y + 0.62 + COLLAR
const EGG_H = 0.38
const EGG_W = 0.145
// each egg sits a little differently, like a real tray, and lies on its side in it
const eggScale = (i: number) => 0.95 + vary(i, 4) * 0.1
const eggRest = (i: number) => FLOOR_Y + EGG_W * eggScale(i) * 0.95
const EGG_RING = 0.6
const HUB_R = 0.22
const SPOKES = 8
const LID_LIFT = 1.0
const DOME_LIFT = 0.62
// Real eggs in a tray: a mix of cream and light brown shells
const SHELLS = ["#F2E7D6", "#E7D2B2", "#DCC19C", "#F0E3CD", "#E3C9A4", "#D8B88E", "#EDDDC3", "#E0C7A3"]

const eggAngle = (i: number) => (i / EGG_COUNT) * Math.PI * 2 + Math.PI / EGG_COUNT
// Deterministic per-egg variation (same every build, so the poster render matches)
const vary = (i: number, k: number) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return s - Math.floor(s)
}

function eggGeometry() {
  const pts: THREE.Vector2[] = []
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI
    const y = -Math.cos(t) * (EGG_H / 2)
    // blunt end up: the lower half is a touch narrower
    const r = Math.sin(t) * EGG_W * (1 + 0.11 * -Math.cos(t))
    pts.push(new THREE.Vector2(Math.max(r, 1e-4), y))
  }
  return new THREE.LatheGeometry(pts, 48)
}

type Profile = [number, number][]
/** Points along a fillet: a circular arc of radius r around (cx, cy), from angle `from`
 *  to `to`, without its first point (the profile is already there). Rounded edges catch
 *  the light like a moulded or printed part instead of reading as a hard CAD line. */
function arc(cx: number, cy: number, r: number, from: number, to: number, n = 6): Profile {
  return Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * (i + 1)) / n
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
}
/** A solid of revolution from a (radius, y) profile. The v texture coordinate follows
 *  the profile's length (times `vScale`), so a bump map isn't squashed on the way
 *  round a fillet, and layer lines come out evenly spaced. */
function lathe(profile: Profile, vScale = 1, segments = 128) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y))
  const geo = new THREE.LatheGeometry(pts, segments)
  const along = [0]
  for (let j = 1; j < pts.length; j++) along.push(along[j - 1] + pts[j].distanceTo(pts[j - 1]))
  const total = along[along.length - 1]
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let k = 0; k < uv.count; k++) uv.setY(k, (along[k % pts.length] / total) * vScale)
  uv.needsUpdate = true
  return geo
}

/** The base: a cup with a slight draft, a raised band around the top where the two
 *  printed halves meet, a rounded lip the dome sits around, and the tray bed sunk
 *  inside it. v is scaled so the layer-line bump map (repeat 2 per unit of v) gives
 *  about 200 lines up the wall, as on the print. */
function baseGeometry() {
  const R = 1
  const H = BASE_H
  const foot = 0.035
  const band = 0.075
  const out = 0.022
  const top = 0.028
  const inner = R - 0.04
  const lip = 0.012
  const profile: Profile = [
    [0, 0],
    [R - 0.03 - foot, 0],
    ...arc(R - 0.03 - foot, foot, foot, -Math.PI / 2, 0),
    [R, H - band - 0.014],
    [R + out, H - band],
    [R + out, H - top],
    ...arc(R + out - top, H - top, top, 0, Math.PI / 2),
    [inner + lip, H],
    ...arc(inner + lip, H - lip, lip, Math.PI / 2, Math.PI, 4),
    [inner, H - CUP],
    [0, H - CUP],
  ]
  return lathe(profile, 6)
}

/** The lid: a raised rim with rounded edges around a recessed plate the label sits in. */
function lidGeometry() {
  const R = 0.735
  const H = 0.1
  const f = 0.02
  const rim = 0.17
  const fi = 0.008
  const depth = 0.024
  const profile: Profile = [
    [0, 0],
    [R - f, 0],
    ...arc(R - f, f, f, -Math.PI / 2, 0),
    [R, H - f],
    ...arc(R - f, H - f, f, 0, Math.PI / 2),
    [R - rim + fi, H],
    ...arc(R - rim + fi, H - fi, fi, Math.PI / 2, Math.PI, 4),
    [R - rim, H - depth],
    [0, H - depth],
  ]
  return lathe(profile)
}
const LID_PLATE = 0.1 - 0.024

function capGeometry() {
  const R = 0.085
  const H = 0.07
  const f = 0.008
  return lathe([[0, 0], [R - f, 0], ...arc(R - f, f, f, -Math.PI / 2, 0), [R, H - f], ...arc(R - f, H - f, f, 0, Math.PI / 2), [0, H]], 1, 48)
}

function domeGeometry() {
  const prof: [number, number][] = [
    [1.04, 0],
    [1.08, 0.09],
    [1.085, 0.21],
    [1.045, 0.335],
    [0.965, 0.445],
    [0.86, 0.535],
    [0.73, 0.62],
    [0.735, 0.62 + COLLAR],
  ]
  return new THREE.LatheGeometry(
    prof.map(([x, y]) => new THREE.Vector2(x, y)),
    128
  )
}

/** The ring of vent slots around the dome's collar, under the lid: 48 dark slats standing
 *  on the collar as one geometry (the slots read dark, as holes do). Single-sided, so the
 *  far half of the ring doesn't show through the dome over the tray. */
function ventSlatsGeometry() {
  const n = 48
  const w = 0.016
  const h = 0.06
  const r = 0.738
  const y0 = 0.62 + COLLAR / 2
  const tilt = 0
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const corners = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ]
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    for (const [x, y] of corners) {
      const py = y * Math.cos(tilt) + y0
      const pz = -y * Math.sin(tilt) + r
      pos.push(x * Math.cos(a) + pz * Math.sin(a), py, -x * Math.sin(a) + pz * Math.cos(a))
      nor.push(Math.cos(tilt) * Math.sin(a), Math.sin(tilt), Math.cos(tilt) * Math.cos(a))
    }
    const b = i * 4
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3))
  geo.setIndex(idx)
  return geo
}

/** Vertex colours for the printed parts' material: a shade that darkens towards the
 *  floor, as a studio's light falls off down a tall part (the port box is lit evenly). */
function shadeDown(geo: THREE.BufferGeometry, from: number, to: number, floor: number) {
  const pos = geo.attributes.position
  const rgb = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const v = to > from ? lerp(floor, 1, smoothstep(from, to, pos.getY(i))) : 1
    rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = v
  }
  geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3))
  return geo
}
/** A box in the printed material (which wants vertex colours): lit evenly */
const printedBox = (w: number, h: number, d: number) => shadeDown(new THREE.BoxGeometry(w, h, d), 0, 0, 1)

const FLOOR_R = 0.955
// the front bin for pulled duds: outside size and wall thickness
const BIN = { w: 0.42, h: 0.2, d: 0.3, wall: 0.016 }
function makeGeometry() {
  const geo = {
    egg: eggGeometry(),
    dome: domeGeometry(),
    base: shadeDown(baseGeometry(), 0.02, 0.4, 0.78),
    lid: lidGeometry(),
    cap: capGeometry(),
    binFloor: new THREE.BoxGeometry(BIN.w, BIN.wall, BIN.d),
    binWallX: printedBox(BIN.wall, BIN.h, BIN.d),
    binWallZ: printedBox(BIN.w, BIN.h, BIN.wall),
    binDivider: printedBox(0.012, BIN.h - 0.02, BIN.d - 0.03),
    spoke: new RoundedBoxGeometry(0.7, 0.03, 0.034, 2, 0.01),
    vents: ventSlatsGeometry(),
    // the acrylic flange the dome stands on
    flange: new THREE.RingGeometry(1.0, 1.07, 128),
    beam: new THREE.ConeGeometry(0.15, 1, 40, 1, true).translate(0, -0.5, 0),
    halo: new THREE.PlaneGeometry(0.9, 0.9),
  }
  // frustum culling needs these on the first frame; work them out while preparing
  for (const g of Object.values(geo)) g.computeBoundingSphere()
  return geo
}

function makeTextures() {
  const layers = layerLinesTexture()
  layers.repeat.set(1, 2) // the port box: one face per repeat (the base scales its v to match)
  const floor = meshFloorTextures({
    eggs: Array.from({ length: EGG_COUNT }, (_, i) => [(Math.cos(eggAngle(i)) * EGG_RING) / FLOOR_R, (Math.sin(eggAngle(i)) * EGG_RING) / FLOOR_R]),
    egg: EGG_W / FLOOR_R,
    spokes: SPOKES,
    hub: HUB_R / FLOOR_R,
  })
  return {
    floor: floor.map,
    floorBump: floor.bump,
    panel: panelTexture(),
    panelFinish: panelTexture(undefined, undefined, "finish"),
    panelGlow: panelTexture(undefined, undefined, "glow"),
    halo: haloTexture(),
    layers,
    shell: eggShellTexture(),
    grain: grainTexture(),
  }
}

function makeMaterials(tex: ReturnType<typeof makeTextures>) {
  // glossy injection-moulded plastic: a clear coat over a colour whose highlights
  // wander a little with the grain map, as on a real shell
  const moulded = (color: string, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, roughnessMap: tex.grain, clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 1, ...extra })
  return {
    lid: moulded("#2E7E44"),
    // the base and the dud bin, LifeLoop's own parts: 3D-printed PLA, satin, with faint
    // layer lines and the slightly uneven sheen of a print (the lines are kept subtle:
    // strong ones alias into bands at a distance)
    print: new THREE.MeshStandardMaterial({ color: GREEN, vertexColors: true, roughness: 0.46, roughnessMap: tex.grain, bumpMap: tex.layers, bumpScale: 0.26, envMapIntensity: 1.2 }),
    // black plastic: spokes, hub, vent slots, the knob's cap
    dark: new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4 }),
    // the inside of the dud bin: printed too, but in its own shadow
    cavity: new THREE.MeshStandardMaterial({ color: "#163F22", roughness: 0.85, envMapIntensity: 0.3 }),
    // the rubber foot ring under the base
    rubber: new THREE.MeshStandardMaterial({ color: "#1A1D1B", roughness: 0.92, envMapIntensity: 0.3 }),
    // white perforated tray, the brightest diffuse surface in the shot, as in the photo;
    // the lattice's edges stand up in the bump map
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, bumpMap: tex.floorBump, bumpScale: 0.006, color: "#FFFFFF", roughness: 0.7, envMapIntensity: 1 }),
    // laminated label: glossy, glass over the LCD (the finish map), and the LCD's backlight
    // (transparent: it's never behind the dome, so three.js needn't compile it a second
    // time for the dome's refraction pass)
    panel: new THREE.MeshPhysicalMaterial({
      map: tex.panel,
      alphaTest: 0.5,
      transparent: true,
      roughness: 1,
      roughnessMap: tex.panelFinish,
      emissive: "#FFFFFF",
      emissiveMap: tex.panelGlow,
      emissiveIntensity: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
    yolk: moulded("#F2C21A", { roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    // clear acrylic: no tint and no coat on top of the transmission (together they read
    // as smoked glass); it shows the studio's window as one crisp band and otherwise
    // only what's behind it, so the tray keeps its contrast through it
    glass: new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF",
      metalness: 0,
      roughness: 0.02,
      transmission: 0.97,
      thickness: 0.03,
      ior: 1.49,
      specularIntensity: 1,
      envMapIntensity: 1.25,
    }),
    // the heater housing under the lid: dark, as in the photo (a pale one fogged the dome)
    housing: new THREE.MeshStandardMaterial({ color: "#2A302C", roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false }),
    rim: new THREE.MeshStandardMaterial({ color: "#DDE6DF", roughness: 0.12, transparent: true, opacity: 0.2 }),
    // the camera module: anodised aluminium, with a dark glass lens
    metal: new THREE.MeshStandardMaterial({ color: "#2B2F2E", metalness: 0.85, roughness: 0.38 }),
    lens: new THREE.MeshStandardMaterial({ color: "#0B1220", emissive: new THREE.Color("#7CC25A"), emissiveIntensity: 0.15, roughness: 0.15 }),
    beam: new THREE.MeshBasicMaterial({ color: "#7CC25A", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    ring: new THREE.MeshBasicMaterial({ color: "#F4B93E", transparent: true, opacity: 0 }),
    // eggshell: speckled, slightly velvety (sheen), each its own shade
    eggs: Array.from(
      { length: EGG_COUNT },
      (_, i) =>
        new THREE.MeshPhysicalMaterial({
          color: SHELLS[i % SHELLS.length],
          map: tex.shell,
          roughness: 0.5,
          envMapIntensity: 0.9,
          sheen: 0.12,
          sheenRoughness: 0.8,
          sheenColor: new THREE.Color("#FFF4E6"),
          // the candling glow comes through the shell's mottling, as it does on a real egg
          emissive: new THREE.Color(i === DUD_INDEX ? "#FFD66E" : "#FF5A0A"),
          emissiveMap: tex.shell,
          emissiveIntensity: 0,
          transparent: i === DUD_INDEX,
        })
    ),
    halos: Array.from(
      { length: EGG_COUNT },
      (_, i) =>
        new THREE.MeshBasicMaterial({
          map: tex.halo,
          color: i === DUD_INDEX ? "#FFE7A0" : "#FF6A12",
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
    ),
  }
}

// Building the geometry, textures and materials takes a noticeable moment on a phone, so
// IncubatorCanvas has them prepared before the model mounts, one kind per task
let prepared: { geo?: ReturnType<typeof makeGeometry>; tex?: ReturnType<typeof makeTextures>; mat?: ReturnType<typeof makeMaterials> } = {}

export async function prepareModel() {
  await nextTask()
  prepared.geo ??= makeGeometry()
  await nextTask()
  prepared.tex ??= makeTextures()
  await nextTask()
  prepared.mat ??= makeMaterials((prepared.tex ??= makeTextures()))
}

/** The prepared assets, building whatever wasn't prepared. Each set is used by one mount,
 *  so a new mount starts from fresh materials. */
function takeAssets() {
  const geo = prepared.geo ?? makeGeometry()
  const tex = prepared.tex ?? makeTextures()
  const mat = prepared.mat ?? makeMaterials(tex)
  prepared = {}
  return { geo, mat }
}

/** Whether the part and egg labels are mounted (see `labels` on IncubatorModel) */
const Labels = createContext(true)

/** A small HUD tag anchored to a point on the model. No backdrop blur: a dozen blurred
 *  layers moving over WebGL every frame is what made phones stutter, and hidden tags go
 *  fully invisible so they cost nothing. `compact` (phones) shrinks the tag and `shift`
 *  moves it to one side of its anchor, so the tags sit beside the parts they name
 *  instead of covering a small model. */
function Callout({
  position,
  show,
  children,
  tone = "leaf",
  compact = false,
  shift = 0,
}: {
  position: [number, number, number]
  show: boolean
  children: ReactNode
  tone?: "leaf" | "yolk"
  compact?: boolean
  shift?: -1 | 0 | 1
}) {
  if (!useContext(Labels)) return null
  return (
    <Html position={position} center zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
      <div
        className={cn(
          "eyebrow flex items-center rounded-md border border-white/15 bg-ink/85 whitespace-nowrap text-on-ink transition-[opacity,translate,visibility] duration-300",
          compact ? "gap-1 px-2 py-[3px] text-[0.56rem] tracking-[0.08em]" : "gap-1.5 px-2.5 py-1 text-[0.62rem]",
          compact && shift === 1 && "translate-x-[calc(50%_+_0.5rem)]",
          compact && shift === -1 && "-translate-x-[calc(50%_+_0.5rem)]",
          show ? "visible translate-y-0 opacity-100" : "invisible translate-y-1 opacity-0"
        )}
      >
        <span className={cn("rounded-full", compact ? "h-1 w-1" : "h-1.5 w-1.5", tone === "yolk" ? "bg-yolk" : "bg-leaf-bright")} />
        {children}
      </div>
    </Html>
  )
}

export function IncubatorModel({
  progress,
  staticPose,
  stage,
  scan,
  compact = false,
  labels = true,
}: {
  progress: MotionValue<number>
  staticPose?: number
  stage: Stage
  scan: number
  /** phones: smaller labels, set beside the parts they name */
  compact?: boolean
  /** mount the labels: each is its own DOM overlay, so IncubatorCanvas adds them after the first frame */
  labels?: boolean
}) {
  const root = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const dome = useRef<THREE.Group>(null)
  const tray = useRef<THREE.Group>(null)
  const lens = useRef<THREE.Mesh>(null)
  const beam = useRef<THREE.Mesh>(null)
  const eggs = useRef<(THREE.Group | null)[]>([])
  const aimReady = useRef(false)

  const { geo, mat } = useMemo(takeAssets, [])

  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), aim: new THREE.Vector3(), dir: new THREE.Vector3(), down: new THREE.Vector3(0, -1, 0) }), [])

  useFrame((state, delta) => {
    const isStatic = staticPose != null
    const p = clamp01(isStatic ? staticPose : progress.get())
    const t = isStatic ? 0 : state.clock.elapsedTime
    const k = isStatic ? 1 : 1 - Math.exp(-delta * 7)
    const intro = 1 - smoothstep(0, 0.12, p)

    // under the headline the model turns slowly on the spot, as on a turntable; it doesn't
    // bob up and down (a product on a table doesn't float)
    if (root.current) root.current.rotation.y = -0.55 + p * 0.95 + intro * Math.sin(t * 0.25) * 0.06
    const lift = liftOf(p)
    if (lid.current) lid.current.position.y = LID_Y + lift * LID_LIFT
    if (dome.current) dome.current.position.y = DOME_Y + lift * DOME_LIFT
    if (tray.current) tray.current.rotation.y = smoothstep(T.turn[0], T.turn[1], p) * (Math.PI / 4)

    // candling glow per egg
    const dudGone = smoothstep(0.74, 0.8, p)
    for (let i = 0; i < EGG_COUNT; i++) {
      let target = 0
      if (stage === 2 && scan >= 0) target = i === scan ? 2.0 : i < scan ? (i === DUD_INDEX ? 1.1 : 0.4) : 0
      if (stage === 3) target = i === DUD_INDEX ? 1.2 : 0.2
      const em = mat.eggs[i]
      em.emissiveIntensity = lerp(em.emissiveIntensity, target, k)
      mat.halos[i].opacity = lerp(mat.halos[i].opacity, Math.min(0.9, target * 0.42), k)
      const g = eggs.current[i]
      if (g && i === DUD_INDEX) {
        g.position.y = eggRest(i) + smoothstep(T.dudLift[0], T.dudLift[1], p) * 0.6
        em.opacity = 1 - dudGone
        mat.halos[i].opacity *= 1 - dudGone
        g.visible = em.opacity > 0.01
      }
    }
    mat.ring.opacity = lerp(mat.ring.opacity, stage === 3 ? 0.9 * (1 - dudGone) : 0, k)

    // scan beam from the lid camera to the current egg
    const scanning = stage === 2 && scan >= 0
    mat.beam.opacity = lerp(mat.beam.opacity, scanning ? 0.34 : 0, k)
    mat.lens.emissiveIntensity = lerp(mat.lens.emissiveIntensity, scanning ? 2.2 : 0.15, k)
    const target = eggs.current[Math.max(0, scan)]
    if (beam.current && lens.current && target) {
      lens.current.getWorldPosition(tmp.a)
      target.getWorldPosition(tmp.b)
      if (!aimReady.current) {
        tmp.aim.copy(tmp.b)
        aimReady.current = true
      }
      tmp.aim.lerp(tmp.b, k)
      tmp.dir.subVectors(tmp.aim, tmp.a)
      const len = tmp.dir.length()
      beam.current.position.copy(tmp.a)
      beam.current.scale.set(1, len, 1)
      beam.current.quaternion.setFromUnitVectors(tmp.down, tmp.dir.normalize())
      beam.current.visible = mat.beam.opacity > 0.005
    }
  })

  return (
    <Labels.Provider value={labels}>
      <group ref={root}>
        {/* base: the printed cup and the rubber foot ring */}
        <mesh geometry={geo.base} material={mat.print} receiveShadow />
        <mesh material={mat.rubber} position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.955, 0.016, 8, 128]} />
        </mesh>
        {/* the front bin for pulled duds, open at the top with two cells: the 3D-printed part */}
        <group position={[0, 0.55, 1.12]}>
          <mesh geometry={geo.binFloor} material={mat.cavity} position={[0, -BIN.h / 2 + BIN.wall / 2, 0]} />
          <mesh geometry={geo.binWallZ} material={mat.print} position={[0, 0, BIN.d / 2 - BIN.wall / 2]} castShadow />
          <mesh geometry={geo.binWallZ} material={mat.print} position={[0, 0, -BIN.d / 2 + BIN.wall / 2]} />
          <mesh geometry={geo.binWallX} material={mat.print} position={[BIN.w / 2 - BIN.wall / 2, 0, 0]} castShadow />
          <mesh geometry={geo.binWallX} material={mat.print} position={[-BIN.w / 2 + BIN.wall / 2, 0, 0]} castShadow />
          <mesh geometry={geo.binDivider} material={mat.print} position={[0, -0.01, 0]} />
        </group>

        {/* egg tray: mesh floor, spokes, turner hub, eggs */}
        <group ref={tray}>
          <mesh material={mat.floor} position={[0, FLOOR_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[FLOOR_R, 128]} />
          </mesh>
          {Array.from({ length: SPOKES }, (_, k) => {
            const a = (k / SPOKES) * Math.PI * 2
            return <mesh key={k} geometry={geo.spoke} material={mat.dark} position={[Math.cos(a) * 0.57, FLOOR_Y + 0.015, Math.sin(a) * 0.57]} rotation={[0, -a, 0]} castShadow receiveShadow />
          })}
          <mesh material={mat.dark} position={[0, FLOOR_Y + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[HUB_R, 0.022, 12, 64]} />
          </mesh>
          <mesh material={mat.dark} position={[0, FLOOR_Y + 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 0.06, 24]} />
          </mesh>
          {/* where the dud sits: highlighted when it's flagged */}
          <mesh material={mat.ring} position={[Math.cos(eggAngle(DUD_INDEX)) * EGG_RING, FLOOR_Y + 0.012, Math.sin(eggAngle(DUD_INDEX)) * EGG_RING]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.21, 0.012, 8, 48]} />
          </mesh>
          {Array.from({ length: EGG_COUNT }, (_, i) => {
            const a = eggAngle(i)
            const dud = i === DUD_INDEX
            const s = eggScale(i)
            // lying along the ring between the spokes, blunt end one way or the other,
            // each at a slightly different angle
            return (
              <group key={i} ref={(el) => void (eggs.current[i] = el)} position={[Math.cos(a) * EGG_RING, eggRest(i), Math.sin(a) * EGG_RING]} rotation={[0, -a + (vary(i, 2) - 0.5) * 0.24, 0]}>
                <mesh geometry={geo.egg} material={mat.eggs[i]} rotation={[(vary(i, 5) < 0.5 ? 1 : -1) * (Math.PI / 2) + (vary(i, 1) - 0.5) * 0.2, 0, (vary(i, 3) - 0.5) * 0.2]} scale={[s, s, s]} castShadow receiveShadow />
                <Billboard>
                  <mesh geometry={geo.halo} material={mat.halos[i]} />
                </Billboard>
                <Callout position={[0, EGG_W * 2.1, 0]} show={dud ? (stage === 2 && scan === i) || stage === 3 : stage === 2 && scan === i} tone={dud ? "yolk" : "leaf"} compact={compact}>
                  {dud ? "Dud · no development" : `Egg ${String(i + 1).padStart(2, "0")} · viable`}
                </Callout>
              </group>
            )
          })}
          <Callout position={[0, FLOOR_Y + 0.04, 0.82]} show={stage === 1} compact={compact} shift={1}>
            Egg tray
          </Callout>
          <Callout position={[0, FLOOR_Y + 0.04, 0.82]} show={stage === 4} compact={compact}>
            Auto-turning
          </Callout>
        </group>

        {/* clear dome, its vent slots and the flange it stands on */}
        <group ref={dome} position={[0, DOME_Y, 0]}>
          <mesh geometry={geo.dome} material={mat.glass} renderOrder={10} />
          <mesh geometry={geo.vents} material={mat.dark} />
          <mesh geometry={geo.flange} material={mat.rim} position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={11} />
          <mesh material={mat.rim} rotation={[Math.PI / 2, 0, 0]} renderOrder={11}>
            <torusGeometry args={[1.04, 0.009, 8, 128]} />
          </mesh>
          <Callout position={[0, 0.34, 1.02]} show={stage === 1} compact={compact} shift={-1}>
            Clear dome · sealed
          </Callout>
        </group>

        {/* lid: control panel, yellow cap, and the camera underneath */}
        <group ref={lid} position={[0, LID_Y, 0]}>
          <mesh geometry={geo.lid} material={mat.lid} castShadow receiveShadow />
          <mesh material={mat.panel} position={[0, LID_PLATE + 0.002, 0.04]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1.0, 0.59]} />
          </mesh>
          <mesh geometry={geo.cap} material={mat.yolk} position={[0, LID_PLATE, -0.3]} castShadow />
          <mesh material={mat.dark} position={[0, LID_PLATE + 0.071, -0.3]}>
            <cylinderGeometry args={[0.05, 0.05, 0.004, 32]} />
          </mesh>
          <mesh material={mat.housing} position={[0, -0.075, 0]} renderOrder={10}>
            <cylinderGeometry args={[0.48, 0.48, 0.15, 64, 1, true]} />
          </mesh>
          <mesh material={mat.metal} position={[0, -0.17, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.075, 0.05, 32]} />
          </mesh>
          <mesh ref={lens} material={mat.lens} position={[0, -0.2, 0]}>
            <cylinderGeometry args={[0.036, 0.036, 0.012, 32]} />
          </mesh>
          <Callout position={[0, 0.26, 0.2]} show={stage === 1} compact={compact} shift={1}>
            Control panel
          </Callout>
          <Callout position={[0, -0.36, 0.25]} show={stage === 2} compact={compact}>
            Camera · computer vision
          </Callout>
        </group>
      </group>

      {/* world-space scan beam (aimed each frame) */}
      <mesh ref={beam} geometry={geo.beam} material={mat.beam} visible={false} renderOrder={12} />
    </Labels.Provider>
  )
}
