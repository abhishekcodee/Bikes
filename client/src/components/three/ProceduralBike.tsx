/**
 * Procedural placeholder motorcycle.
 *
 * This is NOT a licensed model: it is a parametric stand-in built from Three.js primitives so the
 * 3D experience works out of the box. Give a catalogue entry a `modelUrl` (GLB/GLTF) in
 * Admin → Motorcycles and <BikeModel> will load that asset instead. See README → "3D assets".
 *
 * Axes: +X is the front of the bike, +Y up, Z is the bike's width. Ground is y = 0.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import type { BodyStyle } from '../../lib/types'

type V2 = [number, number]

function useMaterials(paint: string) {
  return useMemo(() => {
    const paintMat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 })
    return {
      paint: paintMat,
      chrome: new THREE.MeshStandardMaterial({ color: '#d9d9d9', metalness: 1, roughness: 0.18 }),
      alloy: new THREE.MeshStandardMaterial({ color: '#2a2a2e', metalness: 0.85, roughness: 0.35 }),
      engine: new THREE.MeshStandardMaterial({ color: '#1b1b1e', metalness: 0.7, roughness: 0.45 }),
      fins: new THREE.MeshStandardMaterial({ color: '#4a4a50', metalness: 0.9, roughness: 0.3 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#0d0d0e', metalness: 0, roughness: 0.92 }),
      plastic: new THREE.MeshStandardMaterial({ color: '#101012', metalness: 0.1, roughness: 0.55 }),
      leather: new THREE.MeshStandardMaterial({ color: '#141414', metalness: 0, roughness: 0.85 }),
      gold: new THREE.MeshStandardMaterial({ color: '#c99a3b', metalness: 1, roughness: 0.25 }),
      disc: new THREE.MeshStandardMaterial({ color: '#9a9aa0', metalness: 1, roughness: 0.4 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#9fb4c7', metalness: 0, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.35 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e8f1ff', emissiveIntensity: 2.2 }),
      tail: new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff1a1a', emissiveIntensity: 2 }),
      frame: new THREE.MeshStandardMaterial({ color: '#232326', metalness: 0.6, roughness: 0.35 }),
    }
  }, [paint])
}

/** A cylinder spanning two points in the XY plane at depth z. */
function Strut({ a, b, r, z = 0, mat }: { a: V2; b: V2; r: number; z?: number; mat: THREE.Material }) {
  const { pos, len, rot } = useMemo(() => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    return { pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z] as THREE.Vector3Tuple, len: Math.hypot(dx, dy), rot: Math.atan2(dy, dx) - Math.PI / 2 }
  }, [a, b, z])
  return (
    <mesh position={pos} rotation={[0, 0, rot]} material={mat} castShadow>
      <cylinderGeometry args={[r, r, len, 20]} />
    </mesh>
  )
}

function Tube({ points, r, z = 0, mat }: { points: V2[]; r: number; z?: number; mat: THREE.Material }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, z)))
    return new THREE.TubeGeometry(curve, 48, r, 12, false)
  }, [points, r, z])
  return <mesh geometry={geo} material={mat} castShadow />
}

function Wheel({ x, radius, m, spokes = 5, front }: { x: number; radius: number; m: ReturnType<typeof useMaterials>; spokes?: number; front?: boolean }) {
  const tube = radius * 0.2
  const rim = radius - tube * 1.05
  return (
    <group position={[x, radius, 0]}>
      <mesh material={m.rubber} castShadow><torusGeometry args={[radius - tube * 0.6, tube, 24, 72]} /></mesh>
      <mesh material={m.alloy}><torusGeometry args={[rim, tube * 0.28, 12, 72]} /></mesh>
      {Array.from({ length: spokes }).map((_, i) => (
        <mesh key={i} material={m.alloy} rotation={[0, 0, (i / spokes) * Math.PI * 2]} position={[0, 0, 0]} castShadow>
          <boxGeometry args={[rim * 2, 0.028, 0.03]} />
        </mesh>
      ))}
      <mesh material={m.chrome} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.045, 0.045, 0.18, 24]} /></mesh>
      {/* brake discs */}
      {(front ? [0.075, -0.075] : [-0.07]).map((z) => (
        <mesh key={z} material={m.disc} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, z]}>
          <cylinderGeometry args={[radius * (front ? 0.55 : 0.4), radius * (front ? 0.55 : 0.4), 0.008, 48]} />
        </mesh>
      ))}
      {front && [0.085, -0.085].map((z) => (
        <mesh key={z} material={m.gold} position={[-radius * 0.38, radius * 0.32, z]} rotation={[0, 0, 0.5]}><boxGeometry args={[0.07, 0.12, 0.03]} /></mesh>
      ))}
    </group>
  )
}

/** Full fairing built from an extruded side profile so the silhouette reads like a real supersport. */
function SportFairing({ m }: { m: ReturnType<typeof useMaterials> }) {
  const geo = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(0.76, 0.83)
    sh.quadraticCurveTo(0.72, 1.0, 0.57, 1.05)
    sh.lineTo(0.34, 0.92)
    sh.lineTo(0.16, 0.7)
    sh.quadraticCurveTo(0.04, 0.46, 0.06, 0.3)
    sh.lineTo(0.36, 0.27)
    sh.quadraticCurveTo(0.48, 0.38, 0.56, 0.6)
    sh.quadraticCurveTo(0.64, 0.76, 0.76, 0.83)
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 6, curveSegments: 24 })
    g.translate(0, 0, -0.13)
    return g
  }, [])
  const vent = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(0.42, 0.62); sh.lineTo(0.22, 0.6); sh.lineTo(0.18, 0.5); sh.lineTo(0.36, 0.5); sh.lineTo(0.42, 0.62)
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: false })
    g.translate(0, 0, -0.18)
    return g
  }, [])
  return (
    <group>
      <mesh geometry={geo} material={m.paint} castShadow />
      <mesh geometry={vent} material={m.plastic} />
      {[0.07, -0.07].map((z) => (
        <mesh key={z} position={[0.775, 0.85, z]} rotation={[0, 0, -0.5]} material={m.lamp}><boxGeometry args={[0.012, 0.035, 0.07]} /></mesh>
      ))}
      <mesh position={[0.5, 1.1, 0]} rotation={[0, 0, 0.42]} material={m.glass}><boxGeometry args={[0.2, 0.006, 0.24]} /></mesh>
    </group>
  )
}

export function ProceduralBike({ color = '#E8501A', style = 'naked' }: { color?: string; style?: BodyStyle }) {
  const m = useMaterials(color)
  const adv = style === 'adventure'
  const sport = style === 'sport'
  const cruiser = style === 'cruiser'

  const rf = adv ? 0.37 : 0.31 // front wheel radius
  const rr = adv ? 0.33 : 0.31
  const wb = cruiser ? 1.6 : adv ? 1.52 : 1.42
  const fx = wb / 2, rx = -wb / 2
  const lift = adv ? 0.1 : cruiser ? -0.06 : 0
  const head: V2 = [fx - (cruiser ? 0.32 : 0.24), 0.95 + lift + (adv ? 0.06 : 0)]
  const pivot: V2 = [-0.2, 0.46 + lift * 0.6]
  const forkTop: V2 = [head[0] + 0.02, head[1] + 0.06]

  // Main frame rails from steering head to pivot and rear subframe.
  const rail: V2[] = [head, [head[0] - 0.3, head[1] - 0.12], [pivot[0] + 0.12, pivot[1] + 0.32], [pivot[0], pivot[1] + 0.06], pivot]
  const subframe: V2[] = [[pivot[0] + 0.06, pivot[1] + 0.34], [-0.45, 0.86 + lift], [-0.68, 0.94 + lift]]

  return (
    <group>
      <Wheel x={fx} radius={rf} m={m} front spokes={adv ? 12 : 5} />
      <Wheel x={rx} radius={rr} m={m} spokes={adv ? 12 : 5} />

      {/* front forks: upper stanchions + gold lowers */}
      {[0.085, -0.085].map((z) => (
        <group key={z}>
          <Strut a={[fx, rf]} b={[fx - (forkTop[0] - fx) * -0.45, rf + (forkTop[1] - rf) * 0.45]} r={0.026} z={z} mat={adv || sport ? m.gold : m.alloy} />
          <Strut a={[fx - (forkTop[0] - fx) * -0.45, rf + (forkTop[1] - rf) * 0.45]} b={forkTop} r={0.021} z={z} mat={m.chrome} />
        </group>
      ))}
      {/* triple clamp */}
      <mesh position={[forkTop[0], forkTop[1] - 0.02, 0]} material={m.alloy}><boxGeometry args={[0.08, 0.035, 0.22]} /></mesh>

      {/* handlebars */}
      {sport ? (
        [0.12, -0.12].map((z) => (
          <mesh key={z} position={[forkTop[0] - 0.05, forkTop[1] - 0.04, z * 1.6]} rotation={[Math.PI / 2, 0, 0.15]} material={m.alloy}>
            <cylinderGeometry args={[0.014, 0.014, 0.16, 12]} />
          </mesh>
        ))
      ) : (
        <group position={[forkTop[0] - 0.06, forkTop[1] + 0.09, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={m.alloy}><cylinderGeometry args={[0.014, 0.014, cruiser ? 0.8 : 0.7, 12]} /></mesh>
          {[0.32, -0.32].map((z) => (
            <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} material={m.rubber}><cylinderGeometry args={[0.02, 0.02, 0.1, 12]} /></mesh>
          ))}
          {!adv && [0.26, -0.26].map((z) => (
            <group key={z} position={[0.0, 0.05, z]} rotation={[z > 0 ? 0.35 : -0.35, 0, 0]}>
              <mesh material={m.alloy}><cylinderGeometry args={[0.006, 0.006, 0.1, 8]} /></mesh>
              <mesh position={[0, 0.06, 0]} material={m.plastic}><boxGeometry args={[0.02, 0.045, 0.085]} /></mesh>
            </group>
          ))}
          {adv && [0.3, -0.3].map((z) => (
            <mesh key={z} position={[0.07, 0, z]} material={m.plastic}><boxGeometry args={[0.1, 0.07, 0.04]} /></mesh>
          ))}
        </group>
      )}

      {/* frame rails */}
      {[0.11, -0.11].map((z) => (
        <group key={z}>
          <Tube points={rail} r={0.022} z={z} mat={style === 'naked' ? m.paint : m.frame} />
          <Tube points={subframe} r={0.014} z={z * 0.8} mat={m.frame} />
        </group>
      ))}

      {/* swingarm */}
      {[0.1, -0.1].map((z) => <Strut key={z} a={pivot} b={[rx, rr]} r={0.024} z={z} mat={m.alloy} />)}
      {/* rear shock */}
      <Strut a={[pivot[0] - 0.12, pivot[1] + 0.01]} b={[pivot[0] + 0.02, pivot[1] + 0.36]} r={0.03} mat={m.gold} />

      {/* engine block */}
      <group position={[0.04, 0.48 + lift * 0.5, 0]}>
        <RoundedBox args={[0.46, 0.3, 0.3]} radius={0.04} material={m.engine} castShadow />
        <RoundedBox args={[0.22, 0.16, 0.36]} radius={0.03} position={[-0.05, -0.12, 0]} material={m.engine} />
        <group position={[0.1, 0.22, 0]} rotation={[0, 0, -0.35]}>
          <RoundedBox args={[0.24, 0.2, 0.28]} radius={0.03} material={m.engine} castShadow />
          {Array.from({ length: 5 }).map((_, i) => (
            <mesh key={i} position={[0, -0.07 + i * 0.035, 0]} material={m.fins}><boxGeometry args={[0.28, 0.008, 0.31]} /></mesh>
          ))}
        </group>
        {/* side covers */}
        {[0.16, -0.16].map((z) => (
          <mesh key={z} position={[-0.06, -0.02, z]} rotation={[Math.PI / 2, 0, 0]} material={m.fins}><cylinderGeometry args={[0.1, 0.1, 0.02, 32]} /></mesh>
        ))}
      </group>

      {/* exhaust headers + muffler */}
      <Tube points={[[0.24, 0.66 + lift], [0.34, 0.42], [0.22, 0.2], [-0.15, 0.2], [-0.32, 0.3]]} r={0.024} z={0.05} mat={m.chrome} />
      {sport ? (
        <mesh position={[-0.42, 0.34, 0.15]} rotation={[0, 0, Math.PI / 2 + 0.12]} material={m.alloy} castShadow>
          <cylinderGeometry args={[0.055, 0.065, 0.36, 24]} />
        </mesh>
      ) : (
        <group position={[-0.47, adv ? 0.58 : 0.4, 0.17]} rotation={[0, 0, Math.PI / 2 + (adv ? 0.35 : 0.22)]}>
          <mesh material={m.alloy} castShadow><cylinderGeometry args={[0.06, 0.07, 0.34, 24]} /></mesh>
          <mesh position={[0, 0.18, 0]} material={m.chrome}><cylinderGeometry args={[0.035, 0.05, 0.04, 20]} /></mesh>
        </group>
      )}

      {/* fuel tank */}
      <group position={[head[0] - 0.33, head[1] - 0.02, 0]} rotation={[0, 0, -0.1]}>
        <RoundedBox args={[adv ? 0.5 : 0.46, adv ? 0.26 : 0.22, adv ? 0.36 : 0.32]} radius={0.1} smoothness={6} material={m.paint} castShadow />
        <mesh position={[0.02, 0.12, 0]} material={m.alloy}><cylinderGeometry args={[0.04, 0.04, 0.01, 24]} /></mesh>
        {/* knee recess stripe */}
        {[0.165, -0.165].map((z) => <mesh key={z} position={[-0.06, -0.03, z * (adv ? 1.08 : 1)]} material={m.plastic}><boxGeometry args={[0.16, 0.08, 0.005]} /></mesh>)}
      </group>

      {/* seat & tail */}
      {sport ? (
        <>
          <RoundedBox args={[0.34, 0.06, 0.24]} radius={0.025} position={[-0.27, 0.94, 0]} rotation={[0, 0, 0.05]} material={m.leather} castShadow />
          <group position={[-0.58, 1.02, 0]} rotation={[0, 0, 0.22]}>
            <RoundedBox args={[0.36, 0.1, 0.2]} radius={0.04} material={m.paint} castShadow />
            <mesh position={[-0.18, 0, 0]} material={m.tail}><boxGeometry args={[0.02, 0.03, 0.12]} /></mesh>
          </group>
        </>
      ) : (
        <>
          <RoundedBox args={[cruiser ? 0.44 : 0.56, 0.075, cruiser ? 0.32 : 0.26]} radius={0.03} position={[-0.3, (cruiser ? 0.78 : 0.95) + lift, 0]} rotation={[0, 0, 0.04]} material={m.leather} castShadow />
          <group position={[-0.66, 0.95 + lift, 0]} rotation={[0, 0, 0.12]}>
            <RoundedBox args={[0.18, 0.06, 0.16]} radius={0.025} material={adv ? m.alloy : m.paint} />
            <mesh position={[-0.09, 0, 0]} material={m.tail}><boxGeometry args={[0.02, 0.03, 0.1]} /></mesh>
          </group>
          {adv && (
            <mesh position={[-0.6, 0.92 + lift + 0.08, 0]} material={m.alloy}><boxGeometry args={[0.3, 0.015, 0.22]} /></mesh>
          )}
        </>
      )}
      {/* rear hugger / hanger */}
      <mesh position={[rx + 0.12, rr + 0.38, 0]} rotation={[0, 0, -0.5]} material={m.plastic}><boxGeometry args={[0.24, 0.01, 0.12]} /></mesh>

      {/* front fender */}
      <mesh position={[fx, rf, 0]} rotation={[0, 0, adv ? 0.9 : 0.6]} material={adv ? m.paint : m.plastic}>
        <torusGeometry args={[rf + 0.03, 0.055, 6, 32, Math.PI * 0.55]} />
      </mesh>

      {/* front end per style */}
      {sport && <SportFairing m={m} />}
      {adv && (
        <group>
          <RoundedBox args={[0.16, 0.24, 0.26]} radius={0.04} position={[forkTop[0] + 0.07, forkTop[1] + 0.02, 0]} rotation={[0, 0, 0.25]} material={m.paint} castShadow />
          <mesh position={[forkTop[0] + 0.14, forkTop[1] + 0.0, 0]} material={m.lamp}><boxGeometry args={[0.02, 0.07, 0.12]} /></mesh>
          <mesh position={[forkTop[0] + 0.03, forkTop[1] + 0.26, 0]} rotation={[0, 0, 0.4]} material={m.glass}><boxGeometry args={[0.008, 0.3, 0.3]} /></mesh>
          <mesh position={[0.1, 0.2, 0]} material={m.alloy}><boxGeometry args={[0.42, 0.015, 0.22]} /></mesh>
        </group>
      )}
      {(style === 'naked' || cruiser) && (
        <group position={[forkTop[0] + 0.08, forkTop[1] - 0.04, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={m.alloy} castShadow><cylinderGeometry args={[0.085, 0.07, 0.08, 32]} /></mesh>
          <mesh position={[0.042, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.lamp}><cylinderGeometry args={[0.072, 0.072, 0.01, 32]} /></mesh>
        </group>
      )}

      {/* foot pegs */}
      {[0.17, -0.17].map((z) => (
        <mesh key={z} position={[-0.16, 0.42 + lift * 0.5, z]} rotation={[Math.PI / 2, 0, 0]} material={m.alloy}><cylinderGeometry args={[0.012, 0.012, 0.08, 8]} /></mesh>
      ))}
    </group>
  )
}
