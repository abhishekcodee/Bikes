import { Component, Suspense, useLayoutEffect, useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'

/** Target bike length in scene units — GLB assets are rescaled to match the procedural model. */
const TARGET_LENGTH = 2.05
/** Materials whose name matches this are treated as body paint and recoloured by the colour picker. */
const PAINT_MATERIAL = /paint|body|tank|fairing|livery|color|colour/i

function GltfBike({ url, color }: { url: string; color: string }) {
  const { scene } = useGLTF(url)
  const model = useMemo(() => {
    const root = scene.clone(true)
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      // Clone materials so recolouring one viewer never affects another using the same cached asset.
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((mt) => mt.clone()) : mesh.material.clone()
    })
    // Normalise: longest horizontal side → TARGET_LENGTH, wheels on the ground, centred.
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    const s = TARGET_LENGTH / Math.max(size.x, size.z)
    root.scale.setScalar(s)
    if (size.z > size.x) root.rotation.y = Math.PI / 2
    const b2 = new THREE.Box3().setFromObject(root)
    const c = b2.getCenter(new THREE.Vector3())
    root.position.set(-c.x, -b2.min.y, -c.z)
    const wrap = new THREE.Group()
    wrap.add(root)
    return wrap
  }, [scene])

  useLayoutEffect(() => {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mt of mats) {
        const std = mt as THREE.MeshStandardMaterial
        if (PAINT_MATERIAL.test(mt.name) && std.color) std.color.set(color)
      }
    })
  }, [model, color])

  return <primitive object={model} />
}

class Fallback extends Component<{ onError?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err: unknown) { console.warn('[3d] model failed to load.', err); this.props.onError?.() }
  render() { return this.state.failed ? null : this.props.children }
}

/** Renders a licensed GLB/GLTF asset, normalised to the scene. Nothing is drawn if it cannot load. */
export function BikeModel({ url, color, onError }: { url: string; color: string; onError?: () => void }) {
  return (
    <Fallback onError={onError}>
      <Suspense fallback={null}>
        <GltfBike url={url} color={color} />
      </Suspense>
    </Fallback>
  )
}
