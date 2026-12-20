import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { CameraControls } from '@react-three/drei'
import * as THREE from 'three'
import { BikeModel } from './BikeModel'
import { Studio } from './Studio'
import { CanvasLoader } from './CanvasLoader'
import type { BikeColor } from '../../lib/types'

const VIEWS = {
  '3/4': { pos: [3.6, 1.5, 3.6], target: [0, 0.55, 0] },
  Side: { pos: [0, 0.75, 5], target: [0, 0.6, 0] },
  Front: { pos: [4.6, 0.9, 0.001], target: [0, 0.6, 0] },
  Rear: { pos: [-4.6, 1.0, 0.001], target: [0, 0.6, 0] },
  Top: { pos: [0.001, 4.8, 0.6], target: [0, 0.4, 0] },
} as const
type ViewName = keyof typeof VIEWS

/**
 * Full interactive viewer: drag/touch to orbit, wheel/pinch or buttons to zoom,
 * preset camera angles with smooth transitions, live paint changes and auto-rotate.
 */
export default function Viewer({ colors, modelUrl, compact = false, onError }: { colors: BikeColor[]; modelUrl: string; compact?: boolean; onError?: () => void }) {
  const controls = useRef<CameraControls>(null)
  const [color, setColor] = useState(colors[0]?.hex ?? '#E8501A')
  const [view, setView] = useState<ViewName>('3/4')
  const [spin, setSpin] = useState(false)

  useEffect(() => { setColor(colors[0]?.hex ?? '#E8501A') }, [colors])
  useEffect(() => {
    const { pos, target } = VIEWS['3/4']
    controls.current?.setLookAt(pos[0], pos[1], pos[2], target[0], target[1], target[2], false)
  }, [])

  const go = (v: ViewName) => {
    setView(v)
    const { pos, target } = VIEWS[v]
    controls.current?.setLookAt(pos[0], pos[1], pos[2], target[0], target[1], target[2], true)
  }
  const zoom = (d: number) => controls.current?.dolly(d, true)

  return (
    <div className="relative h-full w-full select-none" data-cursor="Drag">
      <Canvas shadows dpr={[1, 1.75]} camera={{ position: [3.6, 1.5, 3.6], fov: 35 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
        <Suspense fallback={<CanvasLoader />}>
          <Studio />
          <BikeModel url={modelUrl} color={color} onError={onError} />
          <AutoSpin enabled={spin} controls={controls} />
        </Suspense>
        <CameraControls ref={controls} makeDefault minDistance={1.6} maxDistance={7} maxPolarAngle={Math.PI / 2 - 0.04} smoothTime={0.45}
          onStart={() => setSpin(false)} />
      </Canvas>

      {/* View presets */}
      <div className="absolute left-3 right-3 sm:left-5 sm:right-auto bottom-3 sm:bottom-5 flex flex-wrap gap-1">
        {(Object.keys(VIEWS) as ViewName[]).map((v) => (
          <button key={v} onClick={() => go(v)}
            className={`h-9 px-3 font-mono text-[10.5px] tracking-[0.16em] uppercase border transition-colors ${view === v ? 'bg-fg text-black border-fg' : 'bg-ink-950/70 backdrop-blur-sm border-line-strong text-mute hover:text-fg'}`}>
            {v}
          </button>
        ))}
      </div>

      {/* Zoom & spin */}
      <div className="absolute right-3 sm:right-5 top-3 sm:top-5 flex flex-col border border-line-strong bg-ink-950/70 backdrop-blur-sm">
        <button onClick={() => zoom(0.7)} className="h-10 w-10 text-fg hover:bg-ink-800 text-lg" aria-label="Zoom in">+</button>
        <button onClick={() => zoom(-0.7)} className="h-10 w-10 text-fg hover:bg-ink-800 text-lg border-t border-line" aria-label="Zoom out">−</button>
        <button onClick={() => setSpin((s) => !s)} className={`h-10 w-10 border-t border-line font-mono text-[10px] ${spin ? 'text-signal' : 'text-mute'} hover:bg-ink-800`} aria-label="Toggle auto rotate" aria-pressed={spin}>360</button>
      </div>

      {/* Colours */}
      {colors.length > 0 && (
        <div className={`absolute ${compact ? 'left-3 top-3' : 'left-3 sm:left-5 top-3 sm:top-5'} bg-ink-950/70 backdrop-blur-sm border border-line-strong p-3`}>
          <p className="eyebrow !text-[10px] mb-2">Paint</p>
          <div className="flex gap-2">
            {colors.map((c) => (
              <button key={c.hex + c.name} onClick={() => setColor(c.hex)} title={c.name} aria-label={`Colour ${c.name}`} aria-pressed={color === c.hex}
                className={`h-7 w-7 border-2 transition-transform ${color === c.hex ? 'border-fg scale-110' : 'border-transparent hover:scale-105'}`} style={{ background: c.hex }} />
            ))}
          </div>
          <p className="mt-2 text-xs text-fg">{colors.find((c) => c.hex === color)?.name}</p>
        </div>
      )}
      <p className="pointer-events-none absolute right-3 sm:right-5 bottom-3 sm:bottom-5 hidden md:block font-mono text-[10px] tracking-[0.18em] text-dim">DRAG TO ROTATE · SCROLL TO ZOOM</p>
    </div>
  )
}

function AutoSpin({ enabled, controls }: { enabled: boolean; controls: React.RefObject<CameraControls | null> }) {
  useEffect(() => {
    if (!enabled) return
    let raf = 0
    let last = performance.now()
    const tick = (t: number) => {
      const dt = (t - last) / 1000
      last = t
      controls.current?.rotate(dt * 0.5, 0, false)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [enabled, controls])
  return null
}
