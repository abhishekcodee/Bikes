import { ContactShadows, Environment, Lightformer } from '@react-three/drei'

/** Studio lighting rig. Uses local Lightformers (no HDRI download) for reflections. */
export function Studio({ accent = '#ff5a1f', floor = true }: { accent?: string; floor?: boolean }) {
  return (
    <>
      <color attach="background" args={['#0a0a0b']} />
      <fog attach="fog" args={['#0a0a0b', 7, 17]} />
      <ambientLight intensity={0.12} />
      <spotLight position={[2.5, 5, 3]} angle={0.45} penumbra={0.9} intensity={60} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <spotLight position={[-4, 2.5, -2]} angle={0.5} penumbra={1} intensity={8} color={accent} />
      <directionalLight position={[-3, 3, 4]} intensity={0.6} />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[-5, 1.5, 0]} rotation-y={Math.PI / 2} scale={[6, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[5, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[6, 1.2, 1]} />
        <Lightformer form="ring" intensity={2.5} color={accent} position={[-3, 1, -5]} scale={2} />
        <Lightformer form="rect" intensity={0.8} position={[0, 0.5, 5]} scale={[10, 0.5, 1]} />
      </Environment>
      {floor && (
        <>
          <mesh rotation-x={-Math.PI / 2} position={[0, -0.001, 0]} receiveShadow>
            <circleGeometry args={[40, 64]} />
            <meshStandardMaterial color="#0e0e10" roughness={0.6} metalness={0.2} />
          </mesh>
          <ContactShadows position={[0, 0.001, 0]} opacity={0.75} scale={6} blur={2.4} far={1.6} resolution={512} color="#000000" />
        </>
      )}
    </>
  )
}
