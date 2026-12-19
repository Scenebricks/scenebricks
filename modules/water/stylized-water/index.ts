import { Color, DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu'
import { sin, cos, uniform, vec3, positionLocal, mix, smoothstep, distance, float } from 'three/tsl'
const defaults = {
  shallow: '#25e7cb',
  deep: '#0561bd',
  height: 0.17,
  speed: 1.1,
  frequency: 1.35,
  opacity: 0.94,
  foam: 0.58,
  lightweight: false,
}
const ranges: Record<string, number[]> = {
  height: [0, 0.65],
  speed: [0, 3],
  frequency: [0.2, 3],
  opacity: [0.2, 1],
  foam: [0, 1],
}
export type Settings = typeof defaults
function validate(next: Settings) {
  for (const [k, v] of Object.entries(next)) {
    if (!Object.hasOwn(defaults, k) || typeof v !== typeof defaults[k as keyof Settings])
      throw Error('Invalid setting ' + k)
    if (typeof v === 'number') {
      const [min, max] = ranges[k]
      if (!Number.isFinite(v) || v < min || v > max) throw RangeError(k + ' out of range')
    } else if (typeof v === 'string' && !/^#[0-9a-f]{6}$/i.test(v)) throw Error('Expected a hex color')
  }
}

function grid(low: boolean) {
  const n = low ? 54 : 168
  return new PlaneGeometry(90, 90, n, n).rotateX(-Math.PI / 2)
}
export function createStylizedWater(options: Partial<Settings> = {}) {
  let settings = { ...defaults, ...options }
  validate(settings)
  const t = uniform(0),
    height = uniform(0),
    opacity = uniform(1),
    freq = uniform(1),
    foam = uniform(0)
  const shallow = uniform(new Color()),
    deep = uniform(new Color()),
    island = uniform(new Vector2(1000, 1000)),
    radius = uniform(0)
  const material = new MeshBasicNodeMaterial({ transparent: true, side: DoubleSide, depthWrite: false })
  const mesh = new Mesh(grid(settings.lightweight), material)
  function graph() {
    const p = positionLocal.xz.mul(freq),
      x = p.x,
      z = p.y
    const a = sin(x.mul(0.86).add(z.mul(0.68)).add(t))
    const b = sin(z.mul(1.61).add(t.mul(1.53)).add(a.mul(1.3)))
    const wave = a.mul(0.57).add(b.mul(0.43))
    material.positionNode = vec3(positionLocal.x, wave.mul(height), positionLocal.z)
    const shore = distance(positionLocal.xz, island).sub(radius)
    const detail = settings.lightweight
      ? b
      : sin(
          z
            .mul(7)
            .add(x.mul(0.83))
            .add(cos(x.mul(2).add(t)).mul(2))
            .add(t.mul(3)),
        )
    const line = sin(shore.mul(5).add(t.mul(2.5)).add(detail.mul(0.69)))
    const rim = float(1).sub(smoothstep(0.22, 1.84, shore.add(a.mul(0.35))))
    const crest = smoothstep(0.82, 0.99, wave.mul(0.54).add(detail.mul(0.46)))
    const froth = rim
      .mul(smoothstep(0.07, 0.64, line).add(0.47))
      .add(crest)
      .mul(foam.mul(1.76))
      .clamp()
    const bands = smoothstep(-0.75, 0.89, wave).mul(0.25)
    const near = float(1).sub(smoothstep(0, 10, shore))
    const base = mix(deep, shallow, bands.add(near.mul(0.76)).add(0.07))
    material.colorNode = mix(base, vec3(0.84, 1, 1), froth)
    material.opacityNode = opacity
    material.needsUpdate = true
  }
  let disposed = false,
    previous = 0
  function active() {
    if (disposed) throw Error('Water disposed')
  }
  function configure(patch: Partial<Settings>) {
    active()
    const next = { ...settings, ...patch }
    validate(next)
    const rebuild = next.lightweight !== settings.lightweight
    settings = next
    shallow.value.set(next.shallow)
    deep.value.set(next.deep)
    height.value = next.height
    opacity.value = next.opacity
    freq.value = next.frequency
    foam.value = next.foam
    if (rebuild) {
      mesh.geometry.dispose()
      mesh.geometry = grid(next.lightweight)
      graph()
    }
  }
  configure(options)
  graph()
  return {
    mesh,
    configure,
    get settings() {
      return { ...settings }
    },
    setShore(x: number, z: number, r: number) {
      active()
      if (![x, z, r].every(Number.isFinite) || r < 0) throw RangeError('Invalid island')
      island.value.set(x, z)
      radius.value = r
    },
    update(seconds: number) {
      active()
      if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
      t.value = seconds === 0 ? 0 : t.value + (seconds - previous) * settings.speed
      previous = seconds
    },
    dispose() {
      if (disposed) return
      disposed = true
      mesh.removeFromParent()
      mesh.geometry.dispose()
      material.dispose()
    },
  }
}
