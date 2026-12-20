import { Suspense, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PresentationControls } from '@react-three/drei'
import * as THREE from 'three'
import { BikeModel } from './BikeModel'
import { Studio } from './Studio'
import { CanvasLoader } from './CanvasLoader'
import type { BodyStyle } from '../../lib/types'

/** Follows the pointer with a damped yaw/pitch for a subtle, cinematic parallax. */
function PointerRig({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const intro = useRef(0)
  useFrame((state, dt) => {
    if (!g.current) return
    intro.current = Math.min(1, intro.current + dt * 0.45)
    const e = 1 - Math.pow(1 - intro.current, 3)
    const targetY = -0.65 + state.pointer.x * 0.35 + (1 - e) * -1.6
    const targetX = state.pointer.y * -0.05
    g.current.rotation.y = THREE.MathUtils.damp(g.current.rotation.y, targetY, 3, dt)
    g.current.rotation.x = THREE.MathUtils.damp(g.current.rotation.x, targetX, 3, dt)
  })
  return <group ref={g}>{children}</group>
}

/** Frames the bike in the upper part of the viewport, leaving room for the headline, on any aspect ratio. */
function CameraRig() {
  const { camera, size } = useThree()
  useFrame(() => {
    const aspect = size.width / size.height
    const halfV = Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))
    // Distance so a ~2.3 unit wide bike fills ~34% of the width on desktop and ~85% on portrait phones.
    const share = aspect < 1 ? 0.85 : aspect < 1.4 ? 0.55 : 0.36
    const dist = Math.max(5.2, 2.3 / (2 * halfV * aspect * share))
    const lookY = aspect < 1 ? -0.9 : -0.32
    camera.position.set(0, 1.0, dist)
    camera.lookAt(0, lookY, 0)
  })
  return null
}

export default function HeroCanvas({ color, style, modelUrl }: { color: string; style: BodyStyle; modelUrl?: string | null }) {
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 1, 7], fov: 32 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
      <Suspense fallback={<CanvasLoader />}>
        <Studio />
        <CameraRig />
        <PresentationControls global cursor snap={false} speed={1.4} polar={[-0.05, 0.12]} azimuth={[-Infinity, Infinity]}>
          <PointerRig>
            <group position={[0, 0, 0]}>
              <BikeModel url={modelUrl} color={color} style={style} />
            </group>
          </PointerRig>
        </PresentationControls>
      </Suspense>
    </Canvas>
  )
}
