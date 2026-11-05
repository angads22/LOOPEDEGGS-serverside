import { createContext, useContext, useMemo, useRef, type ReactNode } from "react"
import { useFrame } from "@react-three/fiber"
import { Billboard, Html } from "@react-three/drei"
import * as THREE from "three"
import type { MotionValue } from "motion/react"

import { cn } from "@/lib/utils"
import { nextTask } from "./env"
import { DUD_INDEX, EGG_COUNT, T, clamp01, lerp, liftOf, smoothstep, type Stage } from "./timeline"
import { eggShellTexture, grainTexture, haloTexture, layerLinesTexture, meshFloorTexture, panelTexture } from "./textures"

/*
  A procedural model of the LifeLoop prototype: green cylindrical base with a
  front port box, wide clear dome over a white mesh floor with dark spokes, and
  a green lid carrying the navy control panel and yellow cap. Proportions are
  taken from the prototype photo (units ≈ base radius).

  Each part is given the finish it has on the real thing, so they read as different
  materials: the shell and lid are glossy moulded plastic with slightly uneven
  highlights, the dud-removal port is a matte 3D print with layer lines, the dome is
  clear acrylic with a ring of vent slots, the tray is matte white perforated plastic,
  the spokes are black plastic, the panel a laminated label
  with a backlit LCD, the camera an anodised metal module, and the foot ring rubber.
*/

const GREEN = "#2D852B"
const DARK = "#1F2523"
const BASE_H = 0.8
const FLOOR_Y = BASE_H + 0.004
const DOME_Y = BASE_H - 0.008
const LID_Y = DOME_Y + 0.62
const EGG_H = 0.25
const EGG_W = 0.088
const EGG_RING = 0.6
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

/** A cylinder (from y=0 to y=height) with rounded top and bottom edges, so the edges
 *  catch the light like a moulded or printed part instead of reading as a hard CAD line.
 *  The v texture coordinate follows the profile's length, so a bump map isn't squashed. */
function roundedCylinderGeometry(radius: number, height: number, fillet: number, segments = 128) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(1e-4, 0), new THREE.Vector2(radius - fillet, 0)]
  const arc = (cx: number, cy: number, from: number, to: number) => {
    for (let i = 1; i <= 6; i++) {
      const a = from + ((to - from) * i) / 6
      pts.push(new THREE.Vector2(cx + Math.cos(a) * fillet, cy + Math.sin(a) * fillet))
    }
  }
  arc(radius - fillet, fillet, -Math.PI / 2, 0)
  arc(radius - fillet, height - fillet, 0, Math.PI / 2)
  pts.push(new THREE.Vector2(1e-4, height))
  const geo = new THREE.LatheGeometry(pts, segments)
  const along = [0]
  for (let j = 1; j < pts.length; j++) along.push(along[j - 1] + pts[j].distanceTo(pts[j - 1]))
  const total = along[along.length - 1]
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let k = 0; k < uv.count; k++) uv.setY(k, along[k % pts.length] / total)
  uv.needsUpdate = true
  return geo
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
  ]
  return new THREE.LatheGeometry(
    prof.map(([x, y]) => new THREE.Vector2(x, y)),
    128
  )
}

/** The ring of vent slots around the top of the dome: 56 slats standing on the dome's
 *  shoulder, leaning in with it, as one geometry. Single-sided, so the far half of the
 *  ring doesn't show through the dome over the tray. */
function ventSlatsGeometry() {
  const n = 56
  const w = 0.011
  const h = 0.078
  const r = 0.9
  const y0 = 0.49
  // the shoulder's profile runs from r 0.965 at y 0.445 to 0.86 at 0.535
  const tilt = Math.atan2(0.105, 0.09)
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

function makeGeometry() {
  const geo = {
    egg: eggGeometry(),
    dome: domeGeometry(),
    base: roundedCylinderGeometry(1, BASE_H, 0.035),
    lid: roundedCylinderGeometry(0.735, 0.08, 0.012),
    cap: roundedCylinderGeometry(0.085, 0.07, 0.008, 48),
    vents: ventSlatsGeometry(),
    // the acrylic flange the dome stands on
    flange: new THREE.RingGeometry(1.0, 1.115, 128),
    beam: new THREE.ConeGeometry(0.15, 1, 40, 1, true).translate(0, -0.5, 0),
    halo: new THREE.PlaneGeometry(0.7, 0.7),
  }
  // frustum culling needs these on the first frame; work them out while preparing
  for (const g of Object.values(geo)) g.computeBoundingSphere()
  return geo
}

function makeTextures() {
  const layers = layerLinesTexture()
  layers.repeat.set(1, 2) // the port box: one face per repeat
  return {
    floor: meshFloorTexture(),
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
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, roughnessMap: tex.grain, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 0.9, ...extra })
  return {
    shell: moulded(GREEN),
    lid: moulded("#287A26"),
    // the dud-removal port, LifeLoop's own part: matte 3D-printed PLA with layer lines
    print: new THREE.MeshStandardMaterial({ color: "#2F8A2D", roughness: 0.72, bumpMap: tex.layers, bumpScale: 0.9, envMapIntensity: 0.55 }),
    // black plastic: spokes, hub, cells, the knob's cap
    dark: new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4 }),
    // the rubber foot ring under the base
    rubber: new THREE.MeshStandardMaterial({ color: "#1A1D1B", roughness: 0.92, envMapIntensity: 0.3 }),
    // matte white perforated tray
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, color: "#F3F4EF", roughness: 0.9, envMapIntensity: 0.5 }),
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
      emissiveIntensity: 0.45,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
    }),
    yolk: moulded("#F2C21A", { roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    // clear acrylic: refracts what's behind it, reflects the studio panels, and keeps a
    // faint haze (the un-transmitted 8%) so its shape reads against the dark page
    glass: new THREE.MeshPhysicalMaterial({
      color: "#EAF2EA",
      metalness: 0,
      roughness: 0.02,
      transmission: 0.92,
      thickness: 0.08,
      ior: 1.49,
      clearcoat: 0.5,
      clearcoatRoughness: 0.04,
      specularIntensity: 0.9,
      envMapIntensity: 1.0,
    }),
    // the vent slats: pale plastic, lit like the tray
    vents: new THREE.MeshStandardMaterial({ color: "#D5DCD4", roughness: 0.6, envMapIntensity: 0.5 }),
    // frosted white skirt under the lid
    housing: new THREE.MeshStandardMaterial({ color: "#E6ECE6", roughness: 0.55, transparent: true, opacity: 0.3, depthWrite: false }),
    rim: new THREE.MeshStandardMaterial({ color: "#DDE6DF", roughness: 0.12, transparent: true, opacity: 0.5 }),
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
          roughness: 0.68,
          envMapIntensity: 0.55,
          sheen: 0.3,
          sheenRoughness: 0.8,
          sheenColor: new THREE.Color("#FFF4E6"),
          emissive: new THREE.Color(i === DUD_INDEX ? "#FFD66E" : "#FF5A0A"),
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

    if (root.current) {
      root.current.rotation.y = -0.55 + p * 0.95 + intro * Math.sin(t * 0.45) * 0.16
      root.current.position.y = intro * Math.sin(t * 0.9) * 0.012
    }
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
        g.position.y = FLOOR_Y + EGG_H / 2 + smoothstep(T.dudLift[0], T.dudLift[1], p) * 0.6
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
        {/* base: the moulded shell, its lip, and the rubber foot ring */}
        <mesh geometry={geo.base} material={mat.shell} receiveShadow />
        <mesh material={mat.shell} position={[0, BASE_H - 0.006, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.985, 0.014, 10, 128]} />
        </mesh>
        <mesh material={mat.rubber} position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.985, 0.016, 8, 128]} />
        </mesh>
        {/* front port box with two cells: the 3D-printed part */}
        <group position={[0, 0.6, 1.04]}>
          <mesh material={mat.print} castShadow receiveShadow>
            <boxGeometry args={[0.36, 0.17, 0.16]} />
          </mesh>
          {[-0.085, 0.085].map((x) => (
            <mesh key={x} material={mat.dark} position={[x, 0.081, 0]}>
              <boxGeometry args={[0.14, 0.01, 0.12]} />
            </mesh>
          ))}
        </group>

        {/* egg tray: mesh floor, spokes, turner hub, eggs */}
        <group ref={tray}>
          <mesh material={mat.floor} position={[0, FLOOR_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[0.99, 128]} />
          </mesh>
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2
            return (
              <mesh key={k} material={mat.dark} position={[Math.cos(a) * 0.61, FLOOR_Y + 0.008, Math.sin(a) * 0.61]} rotation={[0, -a, 0]} receiveShadow>
                <boxGeometry args={[0.78, 0.016, 0.022]} />
              </mesh>
            )
          })}
          <mesh material={mat.dark} position={[0, FLOOR_Y + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.22, 0.022, 12, 64]} />
          </mesh>
          <mesh material={mat.dark} position={[0, FLOOR_Y + 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 0.06, 24]} />
          </mesh>
          {/* where the dud sits: highlighted when it's flagged */}
          <mesh material={mat.ring} position={[Math.cos(eggAngle(DUD_INDEX)) * EGG_RING, FLOOR_Y + 0.012, Math.sin(eggAngle(DUD_INDEX)) * EGG_RING]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.15, 0.012, 8, 48]} />
          </mesh>
          {Array.from({ length: EGG_COUNT }, (_, i) => {
            const a = eggAngle(i)
            const dud = i === DUD_INDEX
            // each egg sits a little differently, like a real tray
            const s = 0.95 + vary(i, 4) * 0.1
            return (
              <group key={i} ref={(el) => void (eggs.current[i] = el)} position={[Math.cos(a) * EGG_RING, FLOOR_Y + EGG_H / 2, Math.sin(a) * EGG_RING]}>
                <mesh geometry={geo.egg} material={mat.eggs[i]} rotation={[(vary(i, 1) - 0.5) * 0.14, vary(i, 2) * Math.PI * 2, (vary(i, 3) - 0.5) * 0.14]} scale={[s, s, s]} castShadow receiveShadow />
                <Billboard>
                  <mesh geometry={geo.halo} material={mat.halos[i]} />
                </Billboard>
                <Callout position={[0, EGG_H * 0.95, 0]} show={dud ? (stage === 2 && scan === i) || stage === 3 : stage === 2 && scan === i} tone={dud ? "yolk" : "leaf"} compact={compact}>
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
          <mesh geometry={geo.vents} material={mat.vents} />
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
          <mesh material={mat.panel} position={[0, 0.082, 0.04]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1.0, 0.59]} />
          </mesh>
          <mesh geometry={geo.cap} material={mat.yolk} position={[0, 0.08, -0.3]} castShadow />
          <mesh material={mat.dark} position={[0, 0.151, -0.3]}>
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
