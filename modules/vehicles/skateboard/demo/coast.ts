import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'
import { paintSky } from './coast-sky'

const tau = Math.PI * 2
type Point = [number, number, number]

/** A shelf of turquoise water, with slender moving highlights and two shoals. */
function sound(scene: T.Scene) {
  const clock = { value: 0 }
  const sea = new T.Mesh(
    new T.CircleGeometry(175, 96).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { clock },
      vertexShader: `
        varying vec2 coast;
        void main(){
          coast = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 coast;
        uniform float clock;
        void main(){
          vec2 p = coast;
          float dist = length(cameraPosition.xz-p);
          float t = clock * .72;
          float bank = min(length((p-vec2(54.,-4.))*vec2(1.1,.73))-10.,
                           length((p-vec2(-9.,-58.))*vec2(.76,1.28))-9.);
          bank = min(bank,length(max(abs(p)-vec2(24.,30.),vec2(0.))));
          float a=sin(p.x*.72 + .65*sin(p.y*.42+t)+t);
          float b=sin(p.y*1.38 + sin(p.x*.21+t*.68) -t);
          float stripe=sin(p.y*4.1+1.6*a+b+t*1.92);
          float small=cos(p.x*3.14+p.y*.24+b-t*1.41);
          float chop=stripe*.56 + a*.24 + small*.2;
          float sea=smoothstep(2.,42.,bank+2.*a+b);
          vec3 col=mix(vec3(.035,.81,.68),vec3(.009,.26,.6),sea);
          col=mix(col,vec3(.012,.39,.74),smoothstep(49.,115.,dist));
          col+=vec3(.04,.1,.1)*(.65*a+.31*b+.36*stripe);
          float glint=smoothstep(.75,.93,chop);
          float sun=pow(max(dot(normalize(p-cameraPosition.xz),vec2(-.78,-.625)),0.),16.);
          col+=vec3(1.,.94,.81)*(glint*.73+sun*(.18+.8*smoothstep(.32,.82,chop)));
          col=mix(col,vec3(.82,1.,.96),.85*(1.-smoothstep(.3,1.92,bank+.45*a+.4*b)));
          col=mix(col,vec3(.63,.86,.96),smoothstep(60.,173.,dist));
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  sea.position.y = -4
  scene.add(sea)
  return clock
}

function archipelago(scene: T.Scene) {
  const random = seeded(386)
  const vertices: number[] = [],
    colors: number[] = []
  const color = new T.Color()
  const tri = (a: Point, b: Point, c: Point, paint: string, shade: number) => {
    vertices.push(...a, ...b, ...c)
    color.set(paint).multiplyScalar(shade)
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b)
  }
  // Irregular contour rings draw a tide line, sandstone strata and a turf cap.
  function island(x: number, z: number, rx: number, rz: number, height: number, distant = false) {
    const n = distant ? 17 : 26
    const seed = random() * tau
    const shelf: number[] = Array.from({ length: n }, () => 0.9 + random() * 0.18)
    const palette = distant
      ? ['#477596', '#427493', '#5789a3', '#678da4', '#76a1b8']
      : ['#225a77', '#b87557', '#e1a36d', '#ffd195', '#91bb52']
    const rings = distant
      ? [
          [1, 0],
          [0.87, 0.22],
          [0.63, 0.45],
          [0.51, 0.67],
          [0.23, 0.85],
          [0, 1],
        ]
      : [
          [1.12, 0],
          [1, 0.13],
          [0.91, 0.58],
          [0.89, 0.86],
          [0.83, 1],
          [0, 1.02],
        ]
    const strips = rings.map(([radius, fraction], row) =>
      Array.from({ length: n }, (_, i): Point => {
        const angle = (tau * i) / n
        const offset = Math.sin(angle * 3 + seed) * 0.05 + Math.sin(angle * 7 + seed) * 0.042
        const scale = radius * (shelf[i] + 0.041 * row * offset)
        const roughness = distant && radius > 0 ? 0.15 : radius > 0 ? 0.055 : 0
        return [
          x + rx * (Math.cos(angle) * scale + (distant ? 0.31 * fraction : 0)),
          -4.8 +
            (height + 4.8) *
              fraction *
              (1 + roughness * Math.sin(angle * 3 + seed) + roughness * (random() - 0.5)),
          z + rz * (Math.sin(angle) * scale + (distant ? -0.22 * fraction : 0)),
        ]
      }),
    )
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const sun = Math.cos((i * tau) / n + 2.48)
      const side = 0.73 + 0.2 * sun + 0.09 * random()
      for (let k = 0; k < 5; k++) {
        const bottom = strips[k],
          top = strips[k + 1]
        const lit = k === 4 ? 1 : side
        const paint = !distant && sun < -0.62 && k > 0 && k < 4 ? '#855e69' : palette[k]
        tri(bottom[i], bottom[j], top[i], paint, lit)
        if (k !== 4) tri(top[i], bottom[j], top[j], paint, lit * (0.95 + random() * 0.14))
      }
    }
  }
  // Leave negative space behind each tower and between island groups.
  for (const [x, z, w, h] of [
    [-108, -91, 37, 31],
    [-81, -109, 31, 20],
    [-56, -114, 23, 13],
    [32, -141, 27, 17],
    [63, -112, 35, 29],
    [86, -91, 27, 18],
    [117, -67, 28, 13],
    [129, 44, 25, 10],
    [114, 77, 42, 24],
    [86, 106, 35, 32],
    [41, 124, 23, 14],
    [-58, 124, 53, 16],
    [-94, 113, 29, 31],
    [-124, 70, 34, 18],
    [-139, 2, 47, 25],
    [-104, -22, 32, 12],
  ])
    island(x, z, w, w * 0.64, h, true)
  for (const [x, z, w, d, h] of [
    [-83, -37, 23, 18, 8],
    [-68, -48, 12, 14, 5],
    [27, -78, 18, 12, 4],
    [45, -74, 16, 14, 9],
    [70, -58, 16, 13, 4],
    [76, 46, 13, 18, 6],
    [62, 69, 18, 13, 9],
    [17, 85, 21, 15, 3],
    [-51, 64, 15, 17, 7],
    [-70, 46, 15, 17, 11],
    [-73, 21, 8, 9, 4],
    [-83, 16, 15, 12, 7],
    [54, -4, 9, 14, 2.2],
    [-9, -58, 12, 7, 1.8],
  ])
    island(x, z, w, d, h)
  const model = new T.BufferGeometry()
  model.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  model.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  scene.add(new T.Mesh(model, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
}

function headlands(scene: T.Scene) {
  const rnd = seeded(74)
  const { box, add, cone, bake, rock } = scenery(scene)
  const chalk = '#fff6dd',
    charcoal = '#152e47'
  function light(x: number, y: number, z: number, s: number, red: string) {
    // The keeper's gallery, lantern panes and iron railing share a single mesh.
    function ring(at: number, top: number, base: number, h: number, c: string) {
      add(new T.CylinderGeometry(top, base, h, 20), c, x, y + s * at, z, s, s, s)
    }
    ring(0.31, 2.14, 2.27, 0.62, charcoal)
    for (let i = 0; i < 5; i++) {
      ring(1.56 + i * 1.9, 1.84 - (i + 1) * 0.14, 1.84 - i * 0.14, 1.91, i % 2 ? red : chalk)
      for (let j = 0; j < 4; j++) {
        const a = j * Math.PI * 0.5
        const r = (1.8 - i * 0.14) * s
        box(
          charcoal,
          x + Math.sin(a) * r,
          y + (1.6 + i * 1.9) * s,
          z + Math.cos(a) * r,
          0.32 * s,
          0.66 * s,
          0.19 * s,
          0,
          a,
        )
      }
    }
    ring(10.34, 1.77, 1.16, 0.5, red)
    ring(10.67, 1.81, 1.81, 0.2, charcoal)
    ring(10.92, 1.06, 1.12, 0.37, red)
    ring(11.92, 0.91, 0.91, 1.7, '#ffdd73')
    for (const [i, r] of [
      [0, 1.77],
      [1, 0.93],
    ]) {
      const n = i ? 8 : 16
      const h = i ? 1.8 : 0.73
      for (let j = 0; j < n; j++) {
        const angle = (j * tau) / n
        box(
          charcoal,
          x + s * r * Math.sin(angle),
          y + (10.77 + 0.5 * h + i * 0.26) * s,
          z + s * r * Math.cos(angle),
          s * (0.066 + i * 0.059),
          h * s,
          s * 0.085,
          0,
          angle,
        )
      }
    }
    add(new T.TorusGeometry(1.77, 0.055, 5, 24), charcoal, x, y + 11.5 * s, z, s, s, s, Math.PI / 2)
    ring(12.82, 1.27, 1.27, 0.18, charcoal)
    ring(13.57, 0.08, 1.37, 1.4, red)
    ring(14.35, 0.043, 0.06, 0.83, charcoal)
    rock('#ffd664', x, y + 14.83 * s, z, 0.135 * s, 0.19 * s, 0.135 * s)
  }
  light(54, 2.16, -4, 1, '#f3381a')
  light(-9, 1.74, -58, 0.61, '#ef5b0d')
  for (const [x, y, z] of [
    [54, 2.18, -10],
    [-3, 1.72, -58],
  ]) {
    box(chalk, x, y + 1.22, z, 3.46, 2.6, 4.21)
    for (const side of [-1, 1]) {
      box('#c33a1a', x + side * 0.93, y + 2.94, z, 2.28, 0.24, 4.7, 0, 0, -side * 0.49)
      box(charcoal, x - 1.742, y + 1.25, z + side * 1.03, 0.08, 0.86, 0.73)
      box(charcoal, x + side * 0.87, y + 1.26, z + 2.13, 0.64, 0.88, 0.08)
    }
    box(chalk, x + 0.75, y + 3.2, z - 1.22, 0.46, 1.46, 0.45)
  }
  for (const [x, y, z, w, d] of [
    [54, 2.15, -4, 5.4, 8.9],
    [-9, 1.8, -58, 8, 4],
    [45, 9, -74, 9, 9],
    [-70, 11, 46, 9, 10],
    [-51, 7, 64, 10, 10],
    [62, 9, 69, 10, 8],
  ]) {
    for (let j = 0; j < 28; j++) {
      const a = rnd() * tau
      const px = x + w * Math.cos(a),
        pz = z + d * Math.sin(a)
      const h = 0.63 + rnd() ** 3 * 3.9
      if (h > 1.4) cone('#196554', px, y + h * 0.36, pz, 0.38 + h * 0.104, h)
      else rock('#679836', px, y, pz, 1, h, 1, a)
    }
    for (let j = 0; j < 12; j++) {
      const a = rnd() * tau
      rock(
        '#9f826e',
        x + w * 1.79 * Math.cos(a),
        -3.73,
        z + d * 1.76 * Math.sin(a),
        1.5,
        0.38 + rnd() * 1.8,
        1.28,
        a,
      )
    }
  }
  bake(false)
}

function gulls(scene: T.Scene) {
  const flock = new T.BufferGeometry()
  const vertices = new T.BufferAttribute(new Float32Array(6 * 4 * 9), 3)
  vertices.setUsage(T.DynamicDrawUsage)
  flock.setAttribute('position', vertices)
  const flight = new T.Mesh(flock, new T.MeshBasicMaterial({ color: '#254462', side: T.DoubleSide }))
  flight.frustumCulled = false
  scene.add(flight)
  return (t: number) => {
    let j = 0
    for (let i = 0; i < 6; i++) {
      const a = (i < 3 ? -0.59 : 1.95) + t * 0.056 + (i % 3) * 0.094
      const y = 8.85 + Math.sin(t * 0.54 + 4 * i) * 1.31 + (i % 3) * 1.04
      const radius = 38 + 2 * i
      const x = Math.sin(a),
        z = -Math.cos(a)
      const bank = 0.26 * Math.cos(t * 0.77 + i)
      const flap = 0.105 + 0.215 * Math.sin(4.85 * t + 2 * i) * Math.max(0.19, Math.cos(t * 1.7 + i))
      function point(along: number, above: number, back: number) {
        vertices.setXYZ(
          j++,
          x * (radius + back) - z * along,
          y + above + along * bank,
          z * (radius + back) + x * along,
        )
      }
      for (const s of [-1, 1]) {
        point(0, 0.09, -0.14)
        point(0, -0.065, 0.14)
        point(s * 0.47, 0.18 + flap, 0)
        point(0, -0.065, 0.14)
        point(s * 0.47, 0.18 + flap, 0)
        point(s * 0.93, 0.08 + flap * 1.57, 0.21)
      }
    }
    vertices.needsUpdate = true
  }
}

export function coast(scene: T.Scene, capture: boolean) {
  paintSky(scene, capture)
  const tide = sound(scene)
  archipelago(scene)
  headlands(scene)
  const flight = gulls(scene)
  flight(0)
  return (seconds: number) => {
    tide.value = seconds
    flight(seconds)
  }
}
