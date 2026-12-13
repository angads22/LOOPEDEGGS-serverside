import { useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import type { MotionValue } from "motion/react"

import { IncubatorModel, prepareModel } from "./IncubatorModel"
import { nextTask, noteDownload } from "./env"
import { backdropTexture, contactShadowTexture, haloTexture, softboxTexture } from "./textures"
import { clamp01, lerp, liftOf, phoneBack, smoothstep, type Stage } from "./timeline"

// The canvas is opaque. On a see-through canvas three.js draws what the clear dome
// transmits over a white half-transparent backdrop, which made the dome look frosted
// wherever nothing sat behind it. The page background is painted by <Backdrop> instead,
// and this clear colour is what the dome sees behind it in its refraction pass: it's the
// page's ink (#0A130C) pre-compensated for ACES tone mapping, so the dome and the page
// come out the same shade.
const CLEAR = "#1b261d"

// How fast this chunk came down decides whether the next visit fetches it at all (hero/env.ts)
noteDownload(import.meta.url)

type V3 = [number, number, number]
// Camera choreography over the scroll story
// (the closed views sit about 25 degrees above the model, as a product shot would)
const KEYS: { p: number; pos: V3; look: V3 }[] = [
  { p: 0, pos: [0, 3.4, 6.7], look: [0, 0.78, 0] },
  { p: 0.22, pos: [0.6, 3.9, 7.8], look: [0, 1.25, 0] }, // exploded view
  { p: 0.42, pos: [0, 4.5, 6.3], look: [0, 1.12, 0] }, // look down into the chamber, lid camera in frame
  { p: 0.66, pos: [1.1, 3.9, 5.8], look: [0.15, 1.05, 0] }, // the dud
  { p: 0.86, pos: [0, 3.4, 6.7], look: [0, 0.78, 0] }, // resealed
  { p: 1, pos: [0, 3.4, 6.7], look: [0, 0.78, 0] },
]

const ZOOM_PHONE = 0.74
// How long the camera, beam and glow lerps take to settle after the last scroll change
const SETTLE_MS = 1500
// The idle float is slow, so it draws about 30 frames a second: half the work, same look
const FLOAT_FRAME_MS = 30

function CameraRig({ progress, staticPose, topInset }: { progress: MotionValue<number>; staticPose?: number; topInset: number }) {
  const pos = useRef(new THREE.Vector3())
  const look = useRef(new THREE.Vector3())
  const current = useRef(new THREE.Vector3(0, 0.6, 0))
  // On-demand (static) canvases draw one frame at a time, and the HTML labels are placed
  // from the previous frame's camera, so render a few extra frames until they catch up
  const settle = useRef(0)
  // the first frame starts settled, matching the poster it replaces (sections/Hero.tsx)
  const first = useRef(true)
  const { width, height } = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    settle.current = 0
    invalidate()
  }, [width, height, staticPose, invalidate])
  useFrame(({ camera, size }, delta) => {
    const p = clamp01(staticPose ?? progress.get())
    let i = 0
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++
    const a = KEYS[i]
    const b = KEYS[i + 1]
    const t = smoothstep(a.p, b.p, p)
    pos.current.set(lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t), lerp(a.pos[2], b.pos[2], t))
    look.current.set(lerp(a.look[0], b.look[0], t), lerp(a.look[1], b.look[1], t), lerp(a.look[2], b.look[2], t))
    // Frame the incubator for the canvas shape. Desktop: tall canvases back off so it fits the width.
    const aspect = size.width / size.height
    let back: number
    let drop = 0
    if (!topInset && size.width < 640) {
      // Phones (incubator above the copy): as big as the width allows, about three
      // quarters of it, and as the height allows. Safari's toolbars leave a short
      // canvas, so move in close while the incubator is shut and pull back as it opens
      // up, aiming a touch lower so the base and its floor shadow stay inside the canvas
      // (the page continues right under it, and a cut-off base reads as a seam).
      back = Math.max((1.05 / aspect) * ZOOM_PHONE, phoneBack(p))
      drop = 0.1
    } else {
      back = Math.max(1, 1.05 / aspect)
      // Where the navbar covers the top of the canvas, short screens (landscape phones,
      // small laptops) back off a little more so the lifted lid stays below it
      if (topInset) back *= Math.max(1, 0.93 / ((size.height - topInset) / size.height))
    }
    if (back !== 1) pos.current.sub(look.current).multiplyScalar(back).add(look.current)
    // The opened-up incubator is tall, so aim a little higher while it's open
    const up = 0.25 * liftOf(p) - drop
    pos.current.y += up
    look.current.y += up
    const k = staticPose != null || first.current ? 1 : 1 - Math.exp(-delta * 6)
    first.current = false
    camera.position.lerp(pos.current, k)
    current.current.lerp(look.current, k)
    camera.lookAt(current.current)
    if (staticPose != null && settle.current < 3) {
      settle.current++
      invalidate()
    }
  })
  return null
}

// A device that draws the scroll story below about 25 frames a second is better off with
// the story's still frames. Judged on frames drawn back to back while the page scrolls:
// the median gap of WATCH_FRAMES of them, twice in a row, after the first WARM_FRAMES
// (shaders and textures are still settling in then).
const SLOW_FRAME_MS = 40
const WATCH_FRAMES = 40
const WARM_FRAMES = 20

/** Draw frames only while something moves: the idle float under the opening headline
 *  (at about 30 a second), and for a moment after each scroll change while the camera,
 *  beam and glow lerps settle. Parked mid-story, or scrolled past, the canvas draws nothing.
 *  It also times the frames it draws while scrolling, and calls `onSlow` once if the
 *  device can't keep up (see SLOW_FRAME_MS). */
function RenderWhileMoving({ progress, enabled, onSlow }: { progress: MotionValue<number>; enabled: boolean; onSlow?: () => void }) {
  const invalidate = useThree((s) => s.invalidate)
  const busyUntil = useRef(0)
  const floatTimer = useRef(0)
  const watch = useRef({ last: 0, busy: false, warm: WARM_FRAMES, gaps: [] as number[], slow: 0, good: 0, done: false })
  useEffect(() => () => window.clearTimeout(floatTimer.current), [])
  useEffect(() => {
    if (!enabled) return
    busyUntil.current = performance.now() + SETTLE_MS
    invalidate()
    return progress.on("change", () => {
      busyUntil.current = performance.now() + SETTLE_MS
      invalidate()
    })
  }, [progress, enabled, invalidate])
  useFrame(() => {
    if (!enabled) return
    const now = performance.now()
    const busy = now < busyUntil.current
    const w = watch.current
    // Only a frame that follows another scroll frame says how fast the device draws: the
    // idle float is paced on purpose, and a parked canvas draws nothing. A gap of a
    // quarter second or more is a hidden tab or a one-off stall, not the frame rate.
    if (onSlow && !w.done && busy && w.busy && now - w.last < 250) {
      if (w.warm > 0) w.warm--
      else if (w.gaps.push(now - w.last) >= WATCH_FRAMES) {
        const median = w.gaps.sort((a, b) => a - b)[WATCH_FRAMES >> 1]
        w.gaps = []
        if (median > SLOW_FRAME_MS) {
          w.good = 0
          if (++w.slow >= 2) {
            w.done = true
            onSlow()
          }
        } else {
          w.slow = 0
          if (++w.good >= 3) w.done = true // fast enough: stop measuring
        }
      }
    }
    w.last = now
    w.busy = busy
    if (busy) invalidate()
    else if (progress.get() < 0.13) {
      window.clearTimeout(floatTimer.current)
      floatTimer.current = window.setTimeout(invalidate, FLOAT_FRAME_MS)
    }
  })
  return null
}

/** The page background (ink, with the faint green studio light under the product) on a
 *  plane that always fills the view far behind the model. It's flagged transparent so
 *  three.js keeps it out of the dome's refraction pass, and not tone mapped so the
 *  colour matches the page exactly. The texture stands for the whole hero box and the
 *  plane shows the part the canvas covers, so the glow continues into the page. */
function Backdrop({ side }: { side: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const tex = useMemo(() => backdropTexture(side ? "side" : "stacked"), [side])
  useEffect(() => () => tex.dispose(), [tex])
  useEffect(() => {
    // where the canvas sits inside the hero box (the sticky viewport in sections/Hero.tsx)
    const c = gl.domElement.getBoundingClientRect()
    const box = gl.domElement.closest("[data-hero-box]")?.getBoundingClientRect() ?? c
    if (!box.width || !box.height) return
    tex.repeat.set(c.width / box.width, c.height / box.height)
    tex.offset.set((c.left - box.left) / box.width, (box.bottom - c.bottom) / box.height)
  }, [gl, tex, size])
  const dir = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    const m = ref.current
    if (!m) return
    const cam = camera as THREE.PerspectiveCamera
    const dist = 30
    m.quaternion.copy(cam.quaternion)
    m.position.copy(cam.position).add(dir.set(0, 0, -dist).applyQuaternion(cam.quaternion))
    const h = 2 * dist * Math.tan((cam.fov * Math.PI) / 360)
    m.scale.set(h * cam.aspect, h, 1)
  })
  return (
    <mesh ref={ref} renderOrder={-10} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** The soft shadow the base leaves on the studio floor, thrown a little away from the
 *  key light, and the pool of that light on the floor around the foot (on a near-black
 *  page a shadow alone can't ground anything: the floor has to catch some light for the
 *  shadow to sit against). Static (the base never moves); a little tighter on phones so
 *  it fades out before the bottom of the short canvas. Transparent, so the dome's
 *  refraction pass skips them like the backdrop. */
function FloorShadow({ lite }: { lite: boolean }) {
  const tex = useMemo(() => contactShadowTexture(lite ? 0.84 : 0.8), [lite])
  const pool = useMemo(() => haloTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  useEffect(() => () => pool.dispose(), [pool])
  const size = lite ? 2.3 : 2.5 // the base's radius is 1
  return (
    <>
      <mesh position={[0.3, 0.001, 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[4.5, 4.5, 1]} renderOrder={-6}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#7CC25A" map={pool} transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[-0.18, 0.002, -0.22]} rotation={[-Math.PI / 2, 0, 0]} scale={[size, size, 1]} renderOrder={-5}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#000000" map={tex} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}

// What the PMREM generator keeps to itself: the materials it filters with, made by
// _allocateTargets. Read only to compile them early, and skipped if three.js renames them.
type PmremInternals = { _setSize?: (size: number) => void; _allocateTargets?: () => THREE.WebGLRenderTarget; _blurMaterial?: THREE.Material | null; _ggxMaterial?: THREE.Material | null }

/** Reflection environment: a product-photo studio, pre-filtered once with PMREM (no HDR
 *  files to load). The room is near black, so the only things the plastic and the
 *  acrylic mirror are the lights: one hard, bright window on the key light's side (the
 *  crisp desaturated highlight a real shell shows), then softboxes with a hot centre and
 *  soft edges for the broad graded reflections: overhead, high behind the model (what a
 *  glossy lid and label mirror into a camera above them), a tall fill on the left, a thin
 *  strip behind on the right, a warm yolk fill and a faint green rim.
 *  `onReady` follows once scene.environment is set. */
function StudioEnvironment({ onReady }: { onReady: () => void }) {
  const { gl, scene, invalidate } = useThree()
  useEffect(() => {
    let live = true
    const room = new THREE.Scene()
    const walls = new THREE.Mesh(new THREE.BoxGeometry(26, 26, 26), new THREE.MeshBasicMaterial({ color: "#070907", side: THREE.BackSide }))
    walls.position.y = 12.9
    room.add(walls)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ color: "#161a16" }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.1
    room.add(floor)
    const soft = softboxTexture()
    const panel = (color: string, strength: number, w: number, h: number, pos: V3, at: V3, hard = false) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: hard ? null : soft, color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }))
      m.position.set(...pos)
      m.lookAt(...at)
      room.add(m)
    }
    panel("#ffffff", 6, 3, 4.5, [6.5, 6, 5], [0, 1, 0], true)
    panel("#ffffff", 2.0, 8, 6, [0, 8.5, 1.5], [0, 0, 0])
    panel("#ffffff", 1.4, 5, 2.5, [0, 6.5, -8.5], [0, 1.4, 0])
    panel("#ffffff", 1.5, 5, 9, [-8, 5, 6], [0, 1, 0])
    panel("#ffffff", 5, 0.7, 10, [6.5, 4.5, -5], [0, 1, 0])
    panel("#FFE3A3", 1.0, 6, 4, [9, 2.5, 3.5], [0, 1, 0])
    panel("#7CC25A", 0.6, 6, 3, [0, 1.5, -9], [0, 1, 0])
    const pmrem = new THREE.PMREMGenerator(gl)
    let target: THREE.WebGLRenderTarget | null = null
    const build = async () => {
      // fromScene would compile the studio's shaders and its own filters on the spot,
      // holding up the page while they link: compile them in the background first. They
      // draw into half-float targets, not the screen (which changes the shader three.js
      // builds), so compile them with one of those set.
      const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100)
      const internals = pmrem as unknown as PmremInternals
      let scratch: THREE.WebGLRenderTarget
      if (internals._setSize && internals._allocateTargets) {
        internals._setSize(256) // fromScene's default size, so it keeps these filters
        scratch = internals._allocateTargets()
      } else scratch = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
      gl.setRenderTarget(scratch)
      const compiling = [gl.compileAsync(room, camera)]
      // (with a position attribute, like the planes the filters draw: it's part of the shader's cache key)
      const quad = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3))
      for (const material of [internals._blurMaterial, internals._ggxMaterial]) {
        if (material) compiling.push(gl.compileAsync(new THREE.Mesh(quad, material), camera))
      }
      gl.setRenderTarget(null)
      await Promise.all(compiling)
      scratch.dispose()
      quad.dispose()
      // Some drivers only finish linking a program when it's first used; make that first
      // use here, one program per task, rather than all at once inside fromScene
      for (const program of gl.info.programs ?? []) {
        if (!live) return
        program.getUniforms()
        await nextTask()
      }
      if (!live) return
      target = pmrem.fromScene(room, 0.02)
      scene.environment = target.texture
      invalidate() // on-demand (reduced-motion) canvases need a redraw with reflections
      onReady()
    }
    build()
    return () => {
      live = false
      scene.environment = null
      target?.dispose()
      pmrem.dispose()
      soft.dispose()
      room.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          ;(o.material as THREE.Material).dispose()
        }
      })
    }
  }, [gl, scene, invalidate, onReady])
  return null
}

/** Moves the scene on to its next build step (see IncubatorCanvas). It lives inside the
 *  canvas so each step starts only once three.js has the previous one: R3F sets up its
 *  renderer asynchronously, so effects outside the canvas run ahead of it. */
function Stepper({ step, setStep, environment }: { step: number; setStep: (step: number) => void; environment: Promise<void> }) {
  useEffect(() => {
    if (step >= 3) return
    let live = true
    // the model waits for the reflections too, so its shaders are compiled with them
    ;(step === 1 ? Promise.all([environment, prepareModel()]) : nextTask()).then(() => live && setStep(step + 1))
    return () => {
      live = false
    }
  }, [step, setStep, environment])
  return null
}

/** Compile every shader the scene draws with before its first frame, off the main thread.
 *  The browser links WebGL programs on its own threads (KHR_parallel_shader_compile), but
 *  the first draw with a program that isn't linked yet blocks the page until it is: about
 *  four seconds of frozen page on a slow phone GPU. So the canvas draws nothing (and the
 *  hero keeps its poster up) until everything is linked. Opaque materials also get the
 *  variant three.js uses to draw them into the dome's refraction target (linear, untoned). */
function Warmup({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let live = true
    const refraction = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    const meshes: THREE.Mesh[] = []
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh)
    })
    const warm = async () => {
      const compiling: Promise<unknown>[] = []
      for (const mesh of meshes) {
        compiling.push(gl.compileAsync(mesh, camera, scene))
        const mats = ([] as THREE.Material[]).concat(mesh.material)
        if (mats.some((m) => !m.transparent && !((m as THREE.MeshPhysicalMaterial).transmission > 0))) {
          gl.setRenderTarget(refraction)
          compiling.push(gl.compileAsync(mesh, camera, scene))
          gl.setRenderTarget(null)
        }
        // one mesh per task, so preparing the shaders doesn't block the page either
        await nextTask()
        if (!live) return
      }
      await Promise.all(compiling)
      // The first frame would also upload every texture and look up every program's
      // uniforms, all in one go: do those now, one per task, so that frame stays short too
      const textures = new Set<THREE.Texture>()
      for (const mesh of meshes) {
        for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
          for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) textures.add(v as THREE.Texture)
        }
      }
      for (const texture of textures) {
        if (!live) return
        gl.initTexture(texture)
        await nextTask()
      }
      for (const program of gl.info.programs ?? []) {
        if (!live) return
        program.getUniforms()
        await nextTask()
      }
      // Some GPU drivers only finish a shader for the exact state it's drawn in at its
      // first real draw, so the first frame still held the page up for two seconds on a
      // Raspberry Pi. Draw each mesh once on its own instead, one per task (with the dome,
      // so its refraction pass runs too), on a hidden canvas: the poster doesn't cover all
      // of it. FirstFrame shows it again.
      gl.domElement.style.visibility = "hidden"
      const shown = meshes.map((m) => m.visible)
      const dome = meshes.filter((m) => ([] as THREE.Material[]).concat(m.material).some((x) => (x as THREE.MeshPhysicalMaterial).transmission > 0))
      for (const mesh of meshes) {
        if (!live) break
        for (const m of meshes) m.visible = m === mesh || dome.includes(m)
        gl.render(scene, camera)
        await nextTask()
      }
      meshes.forEach((m, i) => (m.visible = shown[i]))
    }
    warm().then(() => live && onReady())
    return () => {
      live = false
      refraction.dispose()
    }
  }, [gl, scene, camera, onReady])
  return null
}

/** Reports once the first frame is on screen, so the hero can take its poster down. */
function FirstFrame({ ready, onShown }: { ready: boolean; onShown?: () => void }) {
  const invalidate = useThree((s) => s.invalidate)
  const canvas = useThree((s) => s.gl.domElement)
  const done = useRef(false)
  useEffect(() => {
    if (ready) invalidate()
  }, [ready, invalidate])
  useFrame(() => {
    if (done.current) return
    done.current = true
    // hidden for Warmup's practice draws; this frame is drawn right after
    canvas.style.visibility = ""
    // useFrame runs just before the frame is drawn; it's on screen by the next one
    requestAnimationFrame(() => onShown?.())
  })
  return null
}

export default function IncubatorCanvas({
  progress,
  active,
  staticPose,
  stage,
  scan,
  lite = false,
  side = false,
  topInset = 0,
  onShown,
  onSlow,
}: {
  progress: MotionValue<number>
  active: boolean
  staticPose?: number
  stage: Stage
  scan: number
  /** phones: a lower pixel ratio, no live shadows and compact labels */
  lite?: boolean
  /** the side-by-side hero layout (the canvas runs down the right of the hero box) */
  side?: boolean
  /** px of the canvas top hidden behind the navbar */
  topInset?: number
  /** called once the scene's first frame is on screen */
  onShown?: () => void
  /** called once if the device draws the scroll story too slowly (see RenderWhileMoving) */
  onSlow?: () => void
}) {
  const shadowSize = 1024
  // nothing is drawn until every shader is compiled (see Warmup)
  const [ready, setReady] = useState(false)
  const onReady = useMemo(() => () => setReady(true), [])
  // The scene is put together over several tasks: built in one go it froze a phone for
  // over half a second. Step 0 is the renderer, camera, backdrop and lights, 1 adds the
  // studio reflections, 2 the model (its geometry, textures and materials are prepared in
  // three tasks first) and 3 the shader warm-up. The labels, each a DOM overlay with its
  // own React root, follow the first frame: nothing is labelled until the lid opens.
  const [step, setStep] = useState(0)
  const environment = useMemo(() => {
    let resolve = () => {}
    const promise = new Promise<void>((r) => (resolve = r))
    return { promise, resolve }
  }, [])
  const [labels, setLabels] = useState(false)
  const shown = useMemo(
    () => () => {
      onShown?.()
      nextTask().then(() => setLabels(true))
    },
    [onShown]
  )
  return (
    <Canvas
      dpr={[1, lite ? 1.5 : 1.75]}
      camera={{ position: KEYS[0].pos, fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      // Variance shadow maps: blurred, so the lid and the eggs cast the soft-edged shadows
      // of a studio softbox instead of a hard CAD line. (R3F's default, PCFSoft, was removed
      // from three.js, which swaps it at the first shadow pass and so recompiles every
      // shader the warm-up made.) Phones skip live shadows: with the dome's refraction pass
      // they halved the frame rate while scrolling, and the baked shading carries the look.
      shadows={lite ? false : "variance"}
      frameloop={ready && (staticPose != null || active) ? "demand" : "never"}
      onCreated={({ gl }) => {
        gl.setClearColor(CLEAR, 1)
        // reading shader logs makes the browser wait for each compile; three.js recommends skipping it in production
        gl.debug.checkShaderErrors = import.meta.env.DEV
      }}
    >
      <RenderWhileMoving progress={progress} enabled={ready && staticPose == null && active} onSlow={onSlow} />
      <CameraRig progress={progress} staticPose={staticPose} topInset={topInset} />
      <Backdrop side={side} />
      {/* a pale sky and dark ground: neutral fill, so shadows fall towards grey, not pure green */}
      <hemisphereLight args={["#C9D2C9", "#0A130C", 0.45]} />
      {/* key light with shadows (same side as the studio's window): the lid onto the tray
          when the incubator is open, the eggs onto the floor */}
      <directionalLight position={[4.5, 6.5, 4]} intensity={1.6} castShadow shadow-mapSize={[shadowSize, shadowSize]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-intensity={0.65} shadow-radius={10} shadow-blurSamples={10}>
        <orthographicCamera attach="shadow-camera" args={[-2.8, 2.8, 2.8, -2.8, 2, 18]} />
      </directionalLight>
      <directionalLight position={[-5, 3, 2]} intensity={0.35} color="#DCE6DC" />
      <directionalLight position={[-4, 2.5, -3.5]} intensity={0.45} color="#A9D69A" />
      {step >= 1 && <StudioEnvironment onReady={environment.resolve} />}
      {step >= 2 && <IncubatorModel progress={progress} staticPose={staticPose} stage={stage} scan={scan} compact={lite} labels={labels} />}
      {step >= 2 && <FloorShadow lite={lite} />}
      {/* last, so the meshes and the studio environment exist when it compiles their shaders */}
      {step >= 3 && <Warmup onReady={onReady} />}
      <FirstFrame ready={ready} onShown={shown} />
      <Stepper step={step} setStep={setStep} environment={environment.promise} />
    </Canvas>
  )
}
