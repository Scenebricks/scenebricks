import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function disposeScene(scene: T.Object3D) {
  scene.traverse((o) => {
    if (o instanceof T.DirectionalLight) o.shadow.dispose()
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
      o.geometry.dispose()
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        mat.map?.dispose()
        mat.dispose()
      }
    }
  })
}
export function fit(
  canvas: HTMLCanvasElement,
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  capture = false,
  captureScale = 1,
) {
  const resize = () => {
    const w = Math.max(canvas.clientWidth, 1),
      h = Math.max(canvas.clientHeight, 1)
    renderer.setPixelRatio(capture ? captureScale : Math.min(devicePixelRatio, 1.6))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  resize()
  observer.observe(canvas)
  return () => observer.disconnect()
}
export function seeded(seed = 43) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
}
/** Bake the static world to vertex colours and a handful of draws. */
export function scenery(scene: T.Scene) {
  const shapes: T.BufferGeometry[] = []
  const matrix = new T.Matrix4(),
    euler = new T.Euler(),
    q = new T.Quaternion(),
    pos = new T.Vector3(),
    scale = new T.Vector3()
  const add = (
    geo: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    matrix.compose(pos.set(x, y, z), q.setFromEuler(euler.set(rx, ry, rz)), scale.set(w, h, d))
    g.applyMatrix4(matrix)
    const tint = new T.Color(color)
    const count = g.getAttribute('position').count
    const c = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) tint.toArray(c, 3 * i)
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    shapes.push(g)
  }
  function bake(shadows = true) {
    if (!shapes.length) return
    const geometry = mergeGeometries(shapes)
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 }),
    )
    mesh.castShadow = mesh.receiveShadow = shadows
    scene.add(mesh)
    for (const g of shapes) g.dispose()
    shapes.length = 0
  }
  const box = (
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => add(new T.BoxGeometry(), c, x, y, z, w, h, d, rx, ry, rz)
  const rock = (
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
  ) => add(new T.DodecahedronGeometry(1), c, x, y, z, w, h, d, 0, ry, rz)
  const cone = (c: string, x: number, y: number, z: number, w: number, h: number, ry = 0, rz = 0) =>
    add(new T.ConeGeometry(1, 1, 7), c, x, y, z, w, h, w, 0, ry, rz)
  return { bake, box, rock, cone, add }
}
export function sky(scene: T.Scene, high: string, low: string, sun: T.Vector3) {
  const sphere = new T.Mesh(
    new T.SphereGeometry(210, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        high: { value: new T.Color(high) },
        low: { value: new T.Color(low) },
        sun: { value: sun.clone().normalize() },
      },
      vertexShader: `varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec3 dir;uniform vec3 high,low,sun;
 void main(){
 vec3 d=normalize(dir);
 float light=max(dot(d,sun),0.);
 vec3 c=mix(low,high,smoothstep(-.06,.69,d.y));
 c+=vec3(1.,.74,.46)*(.46*pow(light,8.)+.8*pow(light,90.)+4.*smoothstep(.9987,.999,light));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  )
  scene.add(sphere)
}
/** Rigid articulated field suit with a tinted visor, segmented boots and rescue pack. */
export function explorer() {
  const root = new T.Group()
  const pivot = (p: T.Object3D, x: number, y: number, z: number) => {
    const g = new T.Group()
    p.add(g)
    g.position.set(x, y, z)
    return g
  }
  const shell = '#fffaf0',
    rubber = '#17213a',
    orange = '#ff5915',
    steel = '#475367',
    light = '#46fff9'
  function part(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.045,
  ) {
    const m = new T.Mesh(
      new RoundedBoxGeometry(w, h, d, 2, r),
      new T.MeshStandardMaterial({
        color: c,
        roughness: c === rubber ? 0.26 : 0.64,
        metalness: c === rubber ? 0.28 : 0.03,
        emissive: c === light ? light : 0,
        emissiveIntensity: 0.65,
      }),
    )
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    p.add(m)
    return m
  }
  const hips = pivot(root, 0, 0.81, 0),
    body = pivot(hips, 0, 0.05, 0)
  part(hips, rubber, 0, 0.01, 0, 0.415, 0.205, 0.316)
  part(body, steel, 0, 0.12, 0, 0.372, 0.31, 0.277)
  part(body, shell, 0, 0.29, -0.012, 0.48, 0.31, 0.325, 0.09)
  part(body, orange, 0, 0.36, -0.018, 0.485, 0.07, 0.328)
  part(body, rubber, 0, 0.456, 0, 0.295, 0.095, 0.294)
  const helmet = pivot(body, 0, 0.64, -0.016)
  part(helmet, shell, 0, 0.012, 0, 0.469, 0.444, 0.452, 0.15)
  part(helmet, '#09243a', 0, -0.008, -0.081, 0.48, 0.283, 0.381, 0.112)
  part(helmet, '#275772', 0, 0.05, -0.25, 0.329, 0.087, 0.047)
  part(helmet, orange, 0, 0.111, 0.034, 0.077, 0.231, 0.402, 0.035)
  part(helmet, rubber, 0, -0.055, 0.216, 0.228, 0.072, 0.032)
  part(helmet, light, 0, -0.055, 0.238, 0.152, 0.025, 0.013)
  part(body, rubber, 0, 0.235, 0.195, 0.378, 0.458, 0.182)
  part(body, orange, 0, 0.251, 0.263, 0.347, 0.398, 0.137)
  part(body, '#fb962a', 0, 0.354, 0.324, 0.336, 0.118, 0.037)
  part(body, rubber, 0, 0.195, 0.334, 0.222, 0.155, 0.033)
  part(body, light, 0, 0.213, 0.356, 0.131, 0.034, 0.011)
  part(body, steel, -0.16, 0.5, 0.259, 0.023, 0.266, 0.024)
  const limbs = [-1, 1].map((s) => {
    part(helmet, steel, s * 0.238, -0.019, -0.002, 0.054, 0.162, 0.161)
    part(helmet, orange, s * 0.26, -0.019, -0.002, 0.054, 0.115, 0.116)
    part(body, rubber, s * 0.158, 0.304, -0.163, 0.06, 0.278, 0.057)
    const thigh = pivot(hips, s * 0.126, 0, 0),
      shin = pivot(thigh, 0, -0.376, 0)
    part(thigh, steel, 0, -0.194, 0, 0.197, 0.384, 0.232, 0.082)
    part(thigh, shell, 0, -0.19, 0.014, 0.219, 0.234, 0.239)
    part(shin, rubber, 0, -0.1, 0, 0.176, 0.32, 0.172)
    part(shin, shell, 0, -0.214, 0, 0.193, 0.221, 0.199)
    part(shin, orange, 0, -0.273, 0, 0.198, 0.051, 0.203)
    part(shin, rubber, 0, -0.36, -0.04, 0.215, 0.147, 0.319)
    const arm = pivot(body, s * 0.294, 0.36, 0),
      elbow = pivot(arm, 0, -0.29, 0)
    part(arm, rubber, 0, -0.146, 0, 0.139, 0.341, 0.165)
    part(arm, orange, 0, -0.039, 0, 0.186, 0.199, 0.221, 0.07)
    part(elbow, shell, 0, -0.102, 0, 0.155, 0.223, 0.172)
    part(elbow, steel, 0, -0.175, 0, 0.161, 0.055, 0.179)
    part(elbow, rubber, 0, -0.259, -0.012, 0.141, 0.157, 0.173)
    return { s, thigh, shin, arm, elbow }
  })
  let phase = 0
  function pose(mode: string, speed: number, time: number, dt: number) {
    if (time <= dt) phase = 0
    const swim = mode === 'swim' || mode === 'dive',
      climb = mode === 'climb' || mode === 'ledge',
      swing = mode === 'swing',
      air = mode === 'jump' || mode === 'fall'
    const stride = climb ? 0.72 : Math.min(1, speed / 5)
    phase += dt * (climb ? 6 : swim ? 4 : Math.max(4, speed * 1.91))
    hips.position.y = swim
      ? 1.015 + 0.022 * Math.sin(phase * 2)
      : 0.803 + Math.sin(time * 3) * 0.009 + Math.abs(Math.cos(phase)) * stride * 0.055
    hips.rotation.x = swim ? -1.16 : swing ? 0.32 : climb ? -0.06 : -stride * 0.18
    body.rotation.y = Math.cos(phase) * stride * 0.137
    helmet.rotation.x = swim ? 1.19 : 0.09
    for (const { s, thigh, shin, arm, elbow } of limbs) {
      const a = Math.cos(phase) * s * stride
      if (swim) {
        const stroke = phase + (s > 0 ? Math.PI : 0)
        thigh.rotation.x = a * 0.21
        shin.rotation.x = -0.16 - 0.16 * Math.sin(stroke)
        arm.rotation.x = 2.7 - stroke
        arm.rotation.z = s * 0.43
        elbow.rotation.x = 0.46 - 0.36 * Math.cos(stroke)
        continue
      }
      thigh.rotation.x = air ? s * 0.72 + 0.43 : swing ? s * 0.34 + 0.43 : a * 0.87 + stride * 0.28
      shin.rotation.x = air
        ? -1.27
        : swing
          ? -0.86
          : -0.08 - stride * 0.32 - Math.max(0, Math.sin(phase) * s) * stride * 0.88
      arm.rotation.x = swing ? 2.66 : climb ? 2.12 + a : air ? 0.33 + s * 1.08 : -a * 1.04 - 0.16
      arm.rotation.z = s * (air ? 0.94 : swing ? 0.18 : 0.13)
      elbow.rotation.x = swing ? 0.26 : climb ? 0.7 : 0.24 + stride * 0.9
    }
  }
  const grip = pivot(limbs[1].elbow, 0, -0.259, -0.012)
  return { root, pose, grip }
}
