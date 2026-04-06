import React, { useRef, useEffect, useCallback } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export interface ThreeSceneConfig {
  background?: string
  camera?: { position: [number, number, number]; target?: [number, number, number]; fov?: number }
  orbitControls?: boolean
  /** If true, left-click pans (translates) and right-click rotates. Default: rotate on left. */
  panMode?: boolean
  lights?: LightConfig[]
  objects?: ObjectConfig[]
  label?: string
}

export interface LightConfig {
  type: 'ambient' | 'point' | 'directional'
  color?: string
  intensity?: number
  position?: [number, number, number]
}

export interface ObjectConfig {
  id: string
  geometry:
    | { type: 'sphere'; radius: number }
    | { type: 'box'; width: number; height: number; depth: number }
    | { type: 'cylinder'; radiusTop?: number; radiusBottom?: number; height: number; segments?: number }
    | { type: 'plane'; width: number; height: number }
    | { type: 'torus'; radius: number; tube: number }
    | { type: 'cone'; radius: number; height: number }
    | { type: 'tube'; from: [number, number, number]; to: [number, number, number]; radius: number }
  material: {
    type?: 'standard' | 'basic' | 'phong'
    color?: string
    metalness?: number
    roughness?: number
    emissive?: string
    emissiveIntensity?: number
    opacity?: number
    transparent?: boolean
    texture?: string
    wireframe?: boolean
    doubleSide?: boolean
  }
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number] | number
  animate?: {
    type: 'rotate' | 'orbit' | 'oscillate' | 'pulse'
    axis?: 'x' | 'y' | 'z'
    speed?: number
    radius?: number
    center?: [number, number, number]
    amplitude?: number
    tilt?: number
    min?: number
    max?: number
  }
  label?: string
  onClick?: { emit: string; value: unknown }
}

interface ThreeSceneRendererProps {
  scene: Record<string, unknown>
  height?: number
  onEmit?: (key: string, value: unknown) => void
}

function buildTubeMesh(
  from: [number, number, number],
  to: [number, number, number],
  radius: number,
  material: THREE.Material
): THREE.Mesh {
  const start = new THREE.Vector3(...from)
  const end = new THREE.Vector3(...to)
  const dir = end.clone().sub(start)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8)
  const mesh = new THREE.Mesh(geo, material)
  mesh.position.copy(start.clone().add(end).multiplyScalar(0.5))
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
  return mesh
}

function buildGeometry(geoCfg: ObjectConfig['geometry']): THREE.BufferGeometry {
  switch (geoCfg.type) {
    case 'sphere':
      return new THREE.SphereGeometry(geoCfg.radius, 32, 16)
    case 'box':
      return new THREE.BoxGeometry(geoCfg.width, geoCfg.height, geoCfg.depth)
    case 'cylinder': {
      const rt = geoCfg.radiusTop ?? 1
      const rb = geoCfg.radiusBottom ?? 1
      return new THREE.CylinderGeometry(rt, rb, geoCfg.height, geoCfg.segments ?? 16)
    }
    case 'plane':
      return new THREE.PlaneGeometry(geoCfg.width, geoCfg.height)
    case 'torus':
      return new THREE.TorusGeometry(geoCfg.radius, geoCfg.tube, 16, 64)
    case 'cone':
      return new THREE.ConeGeometry(geoCfg.radius, geoCfg.height, 16)
    case 'tube':
      // handled separately via buildTubeMesh
      return new THREE.CylinderGeometry(geoCfg.radius, geoCfg.radius, 1, 8)
    default:
      return new THREE.BoxGeometry(1, 1, 1)
  }
}

function buildMaterial(
  matCfg: ObjectConfig['material'],
  textureLoader: THREE.TextureLoader
): THREE.Material {
  const matType = matCfg.type ?? 'standard'

  const commonProps: Partial<{
    color: string
    wireframe: boolean
    opacity: number
    transparent: boolean
    side: THREE.Side
  }> = {}
  if (matCfg.color !== undefined) commonProps.color = matCfg.color
  if (matCfg.wireframe !== undefined) commonProps.wireframe = matCfg.wireframe
  if (matCfg.opacity !== undefined) commonProps.opacity = matCfg.opacity
  if (matCfg.transparent !== undefined) commonProps.transparent = matCfg.transparent
  if (matCfg.doubleSide) commonProps.side = THREE.DoubleSide

  let mat: THREE.Material

  if (matType === 'basic') {
    mat = new THREE.MeshBasicMaterial(commonProps)
  } else if (matType === 'phong') {
    const phongProps: THREE.MeshPhongMaterialParameters = { ...commonProps }
    if (matCfg.emissive !== undefined) phongProps.emissive = new THREE.Color(matCfg.emissive)
    if (matCfg.emissiveIntensity !== undefined) phongProps.emissiveIntensity = matCfg.emissiveIntensity
    mat = new THREE.MeshPhongMaterial(phongProps)
  } else {
    const stdProps: THREE.MeshStandardMaterialParameters = { ...commonProps }
    if (matCfg.metalness !== undefined) stdProps.metalness = matCfg.metalness
    if (matCfg.roughness !== undefined) stdProps.roughness = matCfg.roughness
    if (matCfg.emissive !== undefined) stdProps.emissive = new THREE.Color(matCfg.emissive)
    if (matCfg.emissiveIntensity !== undefined) stdProps.emissiveIntensity = matCfg.emissiveIntensity
    mat = new THREE.MeshStandardMaterial(stdProps)
  }

  if (matCfg.texture) {
    textureLoader.load(matCfg.texture, (tex) => {
      if (mat instanceof THREE.MeshStandardMaterial) mat.map = tex
      else if (mat instanceof THREE.MeshPhongMaterial) mat.map = tex
      else if (mat instanceof THREE.MeshBasicMaterial) mat.map = tex
      mat.needsUpdate = true
    })
  }

  return mat
}

export function ThreeSceneRenderer({ scene, height = 360, onEmit }: ThreeSceneRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const onEmitRef = useRef(onEmit)
  useEffect(() => {
    onEmitRef.current = onEmit
  }, [onEmit])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const cfg = scene as ThreeSceneConfig

    // Renderer
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)  // fully transparent background
    renderer.setPixelRatio(window.devicePixelRatio)
    const initWidth = container.clientWidth || canvas.clientWidth || 600
    const initHeight = height
    renderer.setSize(initWidth, initHeight)
    renderer.shadowMap.enabled = true

    // Scene
    const threeScene = new THREE.Scene()
    if (cfg.background) {
      threeScene.background = new THREE.Color(cfg.background)
    }
    // If no background set, renderer stays transparent (alpha: true above)

    // Camera
    const camCfg = cfg.camera
    const fov = camCfg?.fov ?? 60
    const camera = new THREE.PerspectiveCamera(fov, initWidth / initHeight, 0.1, 2000)
    const camPos = camCfg?.position ?? [0, 5, 10]
    camera.position.set(...camPos)

    // OrbitControls
    let controls: OrbitControls | null = null
    if (cfg.orbitControls) {
      controls = new OrbitControls(camera, canvas)
      controls.enableDamping = true
      if (cfg.panMode) {
        controls.mouseButtons = {
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.ROTATE,
        }
      }
      if (camCfg?.target) {
        controls.target.set(...camCfg.target)
        controls.update()
      }
    } else if (camCfg?.target) {
      camera.lookAt(new THREE.Vector3(...camCfg.target))
    }

    // Lights
    if (cfg.lights) {
      for (const lightCfg of cfg.lights) {
        switch (lightCfg.type) {
          case 'ambient': {
            const light = new THREE.AmbientLight(lightCfg.color ?? '#ffffff', lightCfg.intensity ?? 0.5)
            threeScene.add(light)
            break
          }
          case 'point': {
            const light = new THREE.PointLight(lightCfg.color ?? '#ffffff', lightCfg.intensity ?? 1)
            if (lightCfg.position) light.position.set(...lightCfg.position)
            threeScene.add(light)
            break
          }
          case 'directional': {
            const light = new THREE.DirectionalLight(lightCfg.color ?? '#ffffff', lightCfg.intensity ?? 1)
            if (lightCfg.position) light.position.set(...lightCfg.position)
            threeScene.add(light)
            break
          }
        }
      }
    }

    // Objects
    const textureLoader = new THREE.TextureLoader()
    textureLoader.crossOrigin = 'anonymous'
    interface AnimatedMesh {
      mesh: THREE.Mesh
      animate: NonNullable<ObjectConfig['animate']>
      basePosition: THREE.Vector3
    }
    const animatedMeshes: AnimatedMesh[] = []
    const clickableMeshes: Map<THREE.Mesh, { emit: string; value: unknown }> = new Map()

    if (cfg.objects) {
      for (const objCfg of cfg.objects) {
        const material = buildMaterial(objCfg.material, textureLoader)

        let mesh: THREE.Mesh
        if (objCfg.geometry.type === 'tube') {
          const tubeCfg = objCfg.geometry
          mesh = buildTubeMesh(tubeCfg.from, tubeCfg.to, tubeCfg.radius, material)
        } else if (objCfg.geometry.type === 'cylinder') {
          const cylCfg = objCfg.geometry
          const rt = cylCfg.radiusTop ?? 1
          const rb = cylCfg.radiusBottom ?? 1
          const geo = new THREE.CylinderGeometry(rt, rb, cylCfg.height, cylCfg.segments ?? 16)
          mesh = new THREE.Mesh(geo, material)
        } else {
          const geo = buildGeometry(objCfg.geometry)
          mesh = new THREE.Mesh(geo, material)
        }

        if (objCfg.position) mesh.position.set(...objCfg.position)
        if (objCfg.rotation) {
          mesh.rotation.set(...objCfg.rotation)
        }
        if (objCfg.scale !== undefined) {
          if (typeof objCfg.scale === 'number') {
            mesh.scale.setScalar(objCfg.scale)
          } else {
            mesh.scale.set(...objCfg.scale)
          }
        }

        mesh.userData.id = objCfg.id
        threeScene.add(mesh)

        if (objCfg.animate) {
          animatedMeshes.push({
            mesh,
            animate: objCfg.animate,
            basePosition: mesh.position.clone(),
          })
        }

        if (objCfg.onClick) {
          clickableMeshes.set(mesh, objCfg.onClick)
        }
      }
    }

    // Clock
    const clock = new THREE.Clock()
    let elapsed = 0
    let animFrameId = 0

    // Animation loop
    function animate() {
      animFrameId = requestAnimationFrame(animate)
      const delta = clock.getDelta()
      elapsed += delta

      for (const { mesh, animate: anim, basePosition } of animatedMeshes) {
        const axis = anim.axis ?? 'y'
        const speed = anim.speed ?? 1

        switch (anim.type) {
          case 'rotate':
            mesh.rotation[axis] += speed * delta
            break
          case 'orbit': {
            const radius = anim.radius ?? 3
            const center = anim.center ? new THREE.Vector3(...anim.center) : new THREE.Vector3(0, 0, 0)
            const angle = elapsed * speed
            mesh.position.x = center.x + Math.cos(angle) * radius
            mesh.position.z = center.z + Math.sin(angle) * radius
            mesh.position.y = center.y
            break
          }
          case 'oscillate': {
            const amplitude = anim.amplitude ?? 1
            mesh.position[axis] = basePosition[axis] + Math.sin(elapsed * speed) * amplitude
            break
          }
          case 'pulse': {
            const min = anim.min ?? 0.8
            const max = anim.max ?? 1.2
            mesh.scale.setScalar(min + (max - min) * (0.5 + 0.5 * Math.sin(elapsed * speed)))
            break
          }
        }
      }

      if (controls) controls.update()
      renderer.render(threeScene, camera)
    }
    animate()

    // Click handling
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()
    const clickCanvas = canvas  // non-null alias for use inside closure

    function handleClick(event: MouseEvent) {
      const rect = clickCanvas.getBoundingClientRect()
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(mouse, camera)
      const meshList = Array.from(clickableMeshes.keys())
      const intersects = raycaster.intersectObjects(meshList, false)
      if (intersects.length > 0) {
        const hit = intersects[0].object as THREE.Mesh
        const onClick = clickableMeshes.get(hit)
        if (onClick && onEmitRef.current) {
          onEmitRef.current(onClick.emit, onClick.value)
        }
      }
    }
    canvas.addEventListener('click', handleClick)

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth
      const h = height
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    resizeObserver.observe(container)

    // Cleanup
    return () => {
      cancelAnimationFrame(animFrameId)
      resizeObserver.disconnect()
      canvas.removeEventListener('click', handleClick)
      controls?.dispose()
      renderer.dispose()
      // dispose geometries and materials
      threeScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose())
          } else {
            obj.material.dispose()
          }
        }
      })
    }
  }, [scene, height])

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height, position: 'relative', borderRadius: 8, overflow: 'hidden' }}
    >
      <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />
    </div>
  )
}

class ThreeSceneErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  render() {
    if (this.state.hasError && this.state.error) {
      const error = this.state.error
      return (
        <div style={{ background: '#1a1a2e', borderRadius: 8, padding: '16px 20px', color: '#f87171', fontSize: 13 }}>
          ⚠ 3D scene failed to render — {error.message}
        </div>
      )
    }
    return this.props.children
  }
}

export default function ThreeSceneRendererSafe(props: React.ComponentProps<typeof ThreeSceneRenderer>) {
  return (
    <ThreeSceneErrorBoundary>
      <ThreeSceneRenderer {...props} />
    </ThreeSceneErrorBoundary>
  )
}
