import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BikeModel } from './BikeModel'
import { Studio } from './Studio'
import type { BodyStyle } from '../../lib/types'

function Turntable({ active, children }: { active: boolean; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += dt * (active ? 0.9 : 0.15)
  })
  return <group ref={g} rotation-y={-0.7}>{children}</group>
}

/** Lightweight turntable preview used in showcase cards. Renders only while on screen. */
export default function Preview({ color, style, modelUrl, active }: { color: string; style: BodyStyle; modelUrl?: string | null; active: boolean }) {
  return (
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 1.1, 4.3], fov: 30 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
      <Suspense fallback={null}>
        <Studio />
        <Turntable active={active}>
          <BikeModel url={modelUrl} color={color} style={style} />
        </Turntable>
      </Suspense>
    </Canvas>
  )
}
