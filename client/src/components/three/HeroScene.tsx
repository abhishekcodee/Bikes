import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Float, Lightformer, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { MotionValue } from 'framer-motion'

/** Draws plate artwork on a canvas: embossed-look characters, IND-style strip, holographic mark. */
function usePlateTexture(text: string) {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1024; c.height = 256
    const g = c.getContext('2d')!
    const grad = g.createLinearGradient(0, 0, 1024, 256)
    grad.addColorStop(0, '#f4f4f1'); grad.addColorStop(0.5, '#ffffff'); grad.addColorStop(1, '#e4e4df')
    g.fillStyle = grad; g.fillRect(0, 0, 1024, 256)
    g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(14, 14, 996, 228)
    // left strip
    g.fillStyle = '#1b3fa0'; g.fillRect(24, 24, 104, 208)
    g.fillStyle = '#fff'; g.font = 'bold 44px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText('IND', 76, 206)
    g.beginPath(); g.arc(76, 92, 34, 0, Math.PI * 2); g.strokeStyle = '#c9d3ff'; g.lineWidth = 4; g.stroke()
    g.beginPath(); g.arc(76, 92, 20, 0, Math.PI * 2); g.stroke()
    // characters with shadow to fake embossing
    g.font = '800 150px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillText(text, 582, 138)
    g.fillStyle = '#0c0c0d'; g.fillText(text, 576, 132)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [text])
}

function useDocTexture(title: string, accent: string) {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 680
    const g = c.getContext('2d')!
    g.fillStyle = '#f3f2ee'; g.fillRect(0, 0, 512, 680)
    g.fillStyle = accent; g.fillRect(0, 0, 512, 14)
    g.fillStyle = '#111'; g.font = '700 38px "Barlow Condensed", sans-serif'; g.fillText(title.toUpperCase(), 40, 84)
    g.fillStyle = '#9a9a9a'; g.font = '20px "JetBrains Mono", monospace'; g.fillText('VANTA / REGISTRY', 40, 120)
    g.fillStyle = '#d4d3cf'
    for (let i = 0; i < 9; i++) g.fillRect(40, 180 + i * 44, i % 3 === 2 ? 260 : 432, 12)
    g.strokeStyle = accent; g.lineWidth = 4; g.beginPath(); g.arc(400, 590, 44, 0, Math.PI * 2); g.stroke()
    g.fillStyle = accent; g.font = '700 26px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText('OK', 400, 600)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [title, accent])
}

function Plate() {
  const tex = usePlateTexture('VMR 2026')
  return (
    <group>
      <RoundedBox args={[2.6, 0.66, 0.05]} radius={0.04} smoothness={4} castShadow>
        <meshPhysicalMaterial color="#d9d9d6" metalness={0.9} roughness={0.28} clearcoat={1} clearcoatRoughness={0.15} />
      </RoundedBox>
      <mesh position={[0, 0, 0.027]}>
        <planeGeometry args={[2.5, 0.6]} />
        <meshPhysicalMaterial map={tex} metalness={0.2} roughness={0.35} clearcoat={1} clearcoatRoughness={0.05} />
      </mesh>
      {[-1.16, 1.16].map((x) => (
        <mesh key={x} position={[x, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.02, 20]} />
          <meshStandardMaterial color="#bdbdbd" metalness={1} roughness={0.2} />
        </mesh>
      ))}
    </group>
  )
}

function Doc({ title, accent }: { title: string; accent: string }) {
  const tex = useDocTexture(title, accent)
  return (
    <mesh castShadow>
      <boxGeometry args={[0.75, 1, 0.008]} />
      <meshStandardMaterial attach="material-0" color="#e8e7e2" />
      <meshStandardMaterial attach="material-1" color="#e8e7e2" />
      <meshStandardMaterial attach="material-2" color="#e8e7e2" />
      <meshStandardMaterial attach="material-3" color="#e8e7e2" />
      <meshStandardMaterial attach="material-4" map={tex} roughness={0.8} />
      <meshStandardMaterial attach="material-5" color="#dcdbd6" roughness={0.9} />
    </mesh>
  )
}

/** Mouse parallax + scroll-driven tumble for the whole composition. */
function Rig({ progress, children }: { progress?: MotionValue<number>; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const { size } = useThree()
  const narrow = size.width < 768
  useFrame((state, dt) => {
    if (!g.current) return
    const p = progress?.get() ?? 0
    const tx = (narrow ? 0.1 : 1.25) + state.pointer.x * 0.12
    g.current.rotation.y = THREE.MathUtils.damp(g.current.rotation.y, -0.42 + state.pointer.x * 0.35 + p * 1.6, 4, dt)
    g.current.rotation.x = THREE.MathUtils.damp(g.current.rotation.x, 0.12 - state.pointer.y * 0.2 + p * 0.5, 4, dt)
    g.current.position.x = THREE.MathUtils.damp(g.current.position.x, tx, 3, dt)
    g.current.position.y = THREE.MathUtils.damp(g.current.position.y, (narrow ? 0.62 : 0.42) + p * 1.4, 3, dt)
    const s = narrow ? 0.5 : 0.74
    g.current.scale.setScalar(THREE.MathUtils.damp(g.current.scale.x, s * (1 - p * 0.25), 3, dt))
  })
  return <group ref={g}>{children}</group>
}

export default function HeroScene({ progress, accent = '#ff5a1f' }: { progress?: MotionValue<number>; accent?: string }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0, 6], fov: 30 }} gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      style={{ background: 'transparent' }}>
      <Suspense fallback={null}>
        <ambientLight intensity={0.3} />
        <spotLight position={[3, 4, 5]} angle={0.5} penumbra={1} intensity={40} />
        <pointLight position={[-3, -1, 2]} intensity={6} color={accent} />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={4} position={[0, 3, 3]} scale={[6, 1, 1]} />
          <Lightformer form="rect" intensity={2} position={[-4, 0, 2]} rotation-y={Math.PI / 2} scale={[4, 1, 1]} />
          <Lightformer form="ring" intensity={3} color={accent} position={[3, -1, -3]} scale={2} />
        </Environment>
        <Rig progress={progress}>
          <Float speed={1.4} rotationIntensity={0.35} floatIntensity={0.6}>
            <Plate />
          </Float>
          <Float speed={1.1} rotationIntensity={0.6} floatIntensity={0.9}>
            <group position={[-1.15, 0.7, -0.9]} rotation={[0.1, 0.5, -0.12]}><Doc title="Purchase invoice" accent={accent} /></group>
          </Float>
          <Float speed={1.7} rotationIntensity={0.5} floatIntensity={0.8}>
            <group position={[1.05, -0.85, -0.6]} rotation={[-0.1, -0.45, 0.14]}><Doc title="Insurance" accent="#3ccf8e" /></group>
          </Float>
          <Float speed={2} rotationIntensity={1} floatIntensity={1.2}>
            <mesh position={[1.45, 0.85, -1.4]} rotation={[0.6, 0.3, 0]}>
              <torusGeometry args={[0.26, 0.05, 24, 64]} />
              <meshStandardMaterial color="#cfcfcf" metalness={1} roughness={0.15} />
            </mesh>
          </Float>
        </Rig>
      </Suspense>
    </Canvas>
  )
}
