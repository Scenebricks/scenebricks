import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'
import { altitude, center } from './course'

type Point = [number, number, number]
const { PI, sin, cos, min } = Math
const { lerp, smoothstep, clamp } = T.MathUtils
const step = 20,
  start = -1580,
  end = 1980
const sides = [-1, 1]
const fallsAt = [
  [1, 180],
  [0, 460],
  [0, 500],
  [1, 740],
  [1, -220],
  [0, -340],
]

// Both the moving pilot and the terrain mesh sample these cross sections.
// The inlet alternates narrow promontories with open, terraced banks.
function coast(side: number) {
  const upperInlet = seeded(918 + side)
  const route = seeded(981 + side)
  const ridge: Point[][] = []
  for (let d = start; d <= end; d += step) {
    const random = d < -300 ? upperInlet : route
    const head = smoothstep(-d, 70, 950)
    const out = smoothstep(d, 740, 1190)
    const k = d * 0.011 + side * 1.78
    const headland = 0.5 + 0.5 * sin(k * 1.9 + 0.7 * cos(k * 1.34))
    const x0 = center(d) * (1 - out)
    const shore =
      44 + headland * 34 + 25 * (1 + cos(k * 0.95 - 1.1)) + random() * 11 + out * 195 + head * 145
    const ledge = shore + 4 + random() * 4 + (12 - 11 * headland)
    const bluff = ledge + 11 + random() * 14
    const upper = bluff + 10 + 20 * headland + random() * 12
    const crest = upper + 22 + random() * 19
    const shoulder = crest + 50 + random() * 35
    const cap =
      (altitude(d) + 53 + 44 * sin(k * 1.44) + 47 * headland + random() * 22) *
      (1 - 0.44 * out - 0.64 * head)
    const shelf = cap * (0.43 + 0.155 * sin(k * 0.8))
    // Quantize once to the precision of the shared GPU position attribute.
    const p = (r: number, y: number): Point => [Math.fround(x0 + side * r), Math.fround(y), -d]
    ridge.push([
      p(shore, 0),
      p(shore + 2, 3),
      p(ledge, 5 + random() * 3),
      p(lerp(ledge, bluff, 0.44), shelf * 0.43),
      p(bluff, shelf),
      p(upper, shelf + 7 + random() * 5),
      p(lerp(upper, crest, 0.48), lerp(shelf, cap, 0.62)),
      p(crest, cap - 6),
      p(crest + 6, cap),
      p(shoulder, cap + random() * 22),
      p(shoulder + 78, cap + 55 + 55 * sin(k)),
      p(shoulder + 220, cap + 65 + 95 * sin(k * 0.8 + 2)),
    ])
  }
  return ridge
}
const shores = sides.map(coast)

/** Interpolate the exact terrain triangle at the query point. The pilot
 * stays inside the inlet. Plants and buildings are scenery only. */
export function floorAt(x: number, z: number) {
  const row = clamp((-z - start) / step, 0, shores[0].length - 1)
  const i = min(shores[0].length - 2, Math.floor(row))
  const t = row - i
  for (let s = 0; s < 2; s++) {
    const a = shores[s][i],
      b = shores[s][i + 1],
      sign = sides[s]
    let left = lerp(a[0][0], b[0][0], t)
    if ((x - left) * sign < 0) continue
    let low = 0
    for (let j = 1; j < a.length; j++) {
      const right = lerp(a[j][0], b[j][0], t)
      const high = lerp(a[j][1], b[j][1], t)
      if ((right - x) * sign >= 0) {
        const diagonal = lerp(a[j][0], b[j - 1][0], t)
        const mid = lerp(a[j][1], b[j - 1][1], t)
        if ((diagonal - x) * sign > 0) return lerp(low, mid, (x - left) / (diagonal - left))
        return diagonal === right ? high : lerp(mid, high, (x - diagonal) / (right - diagonal))
      }
      left = right
      low = high
    }
    return low
  }
  return 0
}

/** Unlit, baked facets keep the cost of the forest independent of tree count. */
function facets(scene: T.Scene) {
  const vertices: number[] = [],
    colors: number[] = []
  const tint = new T.Color()
  function tri(a: Point, b: Point, c: Point, color: string, brightness = 1, top = 1) {
    vertices.push(...a, ...b, ...c)
    const { r, g, b: blue } = tint.set(color).multiplyScalar(brightness)
    colors.push(r, g, blue, r, g, blue, r * top, g * top, blue * top)
  }
  function bake() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    scene.add(new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
  }
  return { tri, bake }
}

function slopes(scene: T.Scene) {
  const { tri, bake } = facets(scene)
  const rng = seeded(534)
  function fir(x: number, y: number, z: number, h: number) {
    const tint = ['#175650', '#137465', '#336d4f', '#357850', '#166053'][Math.floor(rng() * 5)]
    const a = rng() * 2 * PI
    for (let tier = 0; tier < 3; tier++) {
      const r = h * (0.21 - 0.036 * tier)
      const v = y + h * (0.215 * tier - 0.12)
      const peak: Point = [x, v + h * (0.67 + 0.02 * tier), z]
      const point = (u: number): Point => [x + r * cos(u), v, z + r * sin(u)]
      for (let j = 0; j < 5; j++) {
        const u = a + j * PI * 0.4
        const lit = cos(u + PI * 0.2 + 2.19)
        tri(point(u), point(u + PI * 0.4), peak, tint, (0.66 + 0.34 * lit) * (0.61 + tier * 0.26), 1.38)
      }
    }
  }
  for (let s = 0; s < 2; s++) {
    const coast = shores[s]
    for (let i = 0; i < coast.length - 1; i++) {
      const a = coast[i],
        b = coast[i + 1]
      const sunny = s === 1
      const granite = sunny
        ? ['#958578', '#a19589', '#948482', '#9e9084']
        : ['#435e7c', '#536581', '#4e627a', '#546784']
      const grass = sunny ? ['#6b9d43', '#97ba46', '#b9cc58'] : ['#448e56', '#559f52', '#8bbc57']
      const palette = [
        '#3c5f6a',
        grass[0],
        granite[0],
        granite[1],
        grass[1],
        granite[2],
        granite[3],
        grass[2],
        grass[1],
        '#54836c',
        '#547f82',
      ]
      for (let j = 0; j < a.length - 1; j++) {
        const brightness = (p: Point, q: Point) =>
          clamp(0.84 + (0.55 * sides[s] * (q[0] - p[0])) / step, 0.4, 1.43) + rng() * 0.12
        const color = palette[j]
        const high = j === 2 || j === 3 || j === 5 || j === 6 ? 1.32 : 1
        tri(a[j], b[j], a[j + 1], color, brightness(a[j], b[j]), high)
        tri(a[j + 1], b[j + 1], b[j], color, brightness(a[j + 1], b[j + 1]) * high, 1 / high)
      }
      if (a[0][2] < -1300 || a[0][2] > 610) continue
      const cascade = fallsAt.some(([side, d]) => s === side && -a[0][2] === d)
      for (const [j, n] of [
        [1, 3],
        [4, 6],
        [8, 14],
        [9, 6],
      ]) {
        if (rng() < 0.25) continue
        for (let k = 0; k < n; k++) {
          const t = rng(),
            u = 0.15 + rng() * 0.78
          const x = lerp(lerp(a[j][0], b[j][0], t), lerp(a[j + 1][0], b[j + 1][0], t), u)
          const z = lerp(a[j][2], b[j][2], t)
          if (!cascade || j >= 8)
            fir(x, floorAt(x, z), z, (j === 1 ? 4 : 7) + rng() * (j === 1 ? 7 : 12))
        }
      }
    }
  }
  bake()
}

function mountains(scene: T.Scene) {
  const { tri, bake } = facets(scene)
  const rng = seeded(263)
  function peak(x: number, z: number, r: number, h: number, island = false) {
    const n = island ? 16 : 14
    const offset = rng() * 0.44 - 0.22
    const radius = Array.from({ length: n }, () => 0.74 + rng() * 0.41)
    const rings = island
      ? [
          [1.05, -0.22],
          [0.92, 0.14],
          [0.77, 0.58],
          [0.64, 0.9],
          [0, 1],
        ]
      : [
          [1, -0.15],
          [0.65, 0.4],
          [0.35, 0.7],
          [0.2, 0.83],
          [0, 1],
        ]
    const points = rings.map(([rr, y], j) =>
      radius.map((scale, i): Point => {
        const a = (i * 2 * PI) / n
        const rad = r * rr * (scale + rng() * 0.13)
        const jagged = j === 2 && !island ? 0.24 : 0.085
        return [
          x + offset * r * y + cos(a) * rad,
          h * (y + (rr > 0 ? (rng() - 0.5) * jagged : 0)),
          z + sin(a) * rad * 0.74,
        ]
      }),
    )
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const light = cos(((i + 0.5) * 2 * PI) / n + 2.58) > 0.1
      const colors = island
        ? ['#495e71', '#7d7370', '#50715c', '#88ac4f']
        : light
          ? ['#587896', '#899fbc', '#ebf9fa', '#fff9e4']
          : ['#3c5b85', '#4e688f', '#99bde1', '#bddbf0']
      for (let k = 0; k < 4; k++) {
        const bottom = points[k],
          top = points[k + 1]
        const factor = 0.81 + rng() * 0.27
        tri(bottom[i], bottom[j], top[i], colors[k], factor, 1.12)
        if (k < 3) tri(top[i], top[j], bottom[j], colors[k], factor * (0.85 + rng() * 0.3))
      }
    }
  }
  for (const side of sides) {
    for (let i = 0; i < 12; i++) {
      peak(side * (675 + 205 * rng()), 240 - i * 201, 370 + rng() * 190, 375 + rng() * 240)
    }
  }
  for (const [x, z, r, h] of [
    [-740, -1520, 500, 510],
    [-438, -1830, 635, 462],
    [-145, -1570, 430, 226],
    [205, -1780, 560, 348],
    [530, -1480, 480, 354],
    [32, -2020, 540, 279],
    [-655, 546, 365, 514],
    [590, 785, 403, 457],
    [-728, 1097, 470, 570],
    [-370, 1200, 510, 382],
    [-72, 1440, 480, 428],
    [184, 1500, 650, 390],
    [437, 1200, 510, 481],
    [683, 1090, 430, 513],
  ]) {
    peak(x, z, r, h)
  }
  for (const [x, z, r, h] of [
    [-88, -965, 67, 36],
    [100, -1047, 59, 13],
    [248, -1130, 122, 74],
    [-141, -1275, 165, 77],
    [0, -1355, 84, 41],
    [-108, 832, 104, 56],
    [80, 942, 94, 23],
  ])
    peak(x, z, r, h, true)
  bake()
}

/** One open water strip. Distance to either bank is interpolated along
 * the actual shoreline to tint the shallows and draw a breaking fringe. */
function water(scene: T.Scene, time: { value: number }) {
  const xyz: number[] = [],
    bank: number[] = [],
    indices: number[] = []
  for (let i = 0; i < shores[0].length; i++) {
    const a = shores[0][i][0],
      b = shores[1][i][0]
    xyz.push(...a, lerp(a[0], b[0], 0.5), 0, a[2], ...b)
    bank.push(0, (b[0] - a[0]) / 2, 0)
    if (i) for (const v of [i * 3 - 3, i * 3 - 2]) indices.push(v, v + 1, v + 3, v + 1, v + 4, v + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('bank', new T.Float32BufferAttribute(bank, 1))
  geometry.setIndex(indices)
  scene.add(
    new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: { time },
        vertexShader: `
     attribute float bank;
     varying vec2 p;
     varying float shore;
     void main(){
       p=position.xz;
       shore=bank;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
        fragmentShader: `
     uniform float time;
     varying vec2 p;
     varying float shore;
     void main(){
       vec3 view=cameraPosition-vec3(p.x,0.,p.y);
       float d=length(view);
       float f=sin(.37*p.x+time*.74+cos(p.y*.17-time*.18));
       float w=sin(p.y*.82+time*.76+f+cos(p.x*.075-time*.72));
       float r=cos(p.y*2.5+time*1.76+f+w);
       float small=sin(.62*p.x-.4*p.y+time*.66);
       float chop=.25*w+.29*f+.23*r+.23*small;
       float inlet=min(shore,min(length((p-vec2(-88.,-965.))*vec2(1.,1.38))-60.,length((p-vec2(100.,-1047.))*vec2(1.,1.38))-55.));
       float shadow=smoothstep(3.,41.,inlet+4.*chop);
       float reflected=smoothstep(.25,.50,normalize(-view).x);
       vec3 color=mix(vec3(.026,.76,.57),vec3(.005,.30,.46),smoothstep(1.,29.,inlet+chop*4.));
       color*=.71+.10*sin(.028*p.x+.054*p.y+chop*.3)+.14*shadow;
       color=mix(color,vec3(.008,.20,.29),.28*reflected);
       float sun=pow(max(dot(normalize(-view.xz),normalize(vec2(-.41,-1.))),0.),16.);
       color+=vec3(.021,.073,.08)*chop;
       float glint=smoothstep(.73,.92,chop);
       color+=vec3(1.,.9,.7)*(glint*.57+sun*(.05+smoothstep(.52,.83,chop)*.54));
       color=mix(color,vec3(.79,.96,1.),1.-smoothstep(.2,1.55,shore+chop));
       color=mix(color,vec3(.56,.83,.98),smoothstep(315.,1400.,d));
       gl_FragColor=vec4(color,1.);
       #include <colorspace_fragment>
     }`,
      }),
    ),
  )
}

// Ribbons follow the two drops over each headland, with a shallow pool
// partway down. Their travel direction stays vertical in world space.
function falls(scene: T.Scene, time: { value: number }) {
  const { rock, bake } = scenery(scene)
  const random = seeded(702)
  const vertices: number[] = [],
    uvs: number[] = []
  function veil(s: number, d: number) {
    const i = (d - start) / step
    const a = shores[s][i],
      b = shores[s][i + 1]
    const point = (j: number, t: number): Point => [
      lerp(a[j][0], b[j][0], t) - sides[s] * (j === 8 ? 0 : j === 0 ? 10 : 3.8),
      lerp(a[j][1], b[j][1], t) + (j === 0 ? 0.1 : 1.4),
      -d - t * step,
    ]
    const span = [1.11, 1, 0.91, 0.88, 0.95, 0.76, 0.79, 0.7, 0.68]
    const p = (row: number, u: number) => point(row, 0.5 + (u - 0.5) * span[row])
    for (let j = 0; j < 8; j++) {
      const l = p(j, 0),
        r = p(j, 1),
        topL = p(j + 1, 0),
        topR = p(j + 1, 1)
      vertices.push(...l, ...r, ...topL, ...topL, ...r, ...topR)
      uvs.push(0, j, 1, j, 0, j + 1, 0, j + 1, 1, j, 1, j + 1)
    }
    for (const row of [0, 4, 7]) {
      for (let j = 0; j < 19; j++) {
        const [x, y, z] = p(row, random())
        const r = (1 + random() * 3.8) * (row === 7 ? 0.3 : row === 4 ? 0.69 : 1.22)
        rock('#d9f6ff', x - sides[s] * r * 0.54, y + random() * 2, z, r * 1.3, r, r * 1.4, random())
      }
    }
  }
  for (const [s, d] of fallsAt) veil(s, d)
  bake(false)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  scene.add(
    new T.Mesh(
      geo,
      new T.ShaderMaterial({
        uniforms: { time },
        side: T.DoubleSide,
        vertexShader: `
    varying vec2 v;
    varying vec3 world;
    void main(){
      world=position;
      v=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
        fragmentShader: `
    uniform float time;
    varying vec2 v;
    varying vec3 world;
    void main(){
      float h=world.y+time*36.;
      float u=v.x+.033*sin(h*.085+v.x*7.)+.012*cos(h*.41);
      float flow=sin(u*22.+cos(h*.09))+.37*cos(u*60.+h*.034);
      if(u<.035 || u>.99 || (u>.18 && u<.216))discard;
      float edge=smoothstep(.42,.47,abs(u-.5));
      float foam=clamp(.38+.25*flow+.16*sin(h*.16+2.*flow)+edge*.58,0.,1.);
      vec3 color=mix(vec3(.127,.61,.82),vec3(.92,1.,1.),foam);
      color=mix(color,vec3(.44,.72,.94),smoothstep(30.,1010.,distance(cameraPosition,world)));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
      }),
    ),
  )
}

function village(scene: T.Scene) {
  const { add, box, rock, cone, bake } = scenery(scene)
  const white = '#fff9df',
    red = '#ef3c1f',
    iron = '#143349'
  const rnd = seeded(340)
  // A striped coastal light gives the pilot a landmark on the final glide.
  function light(x: number, y: number, z: number, s: number) {
    const band = (h: number, top: number, base: number, height: number, color: string) => {
      add(new T.CylinderGeometry(top, base, height, 16), color, x, y + h * s, z, s, s, s)
    }
    band(0.1, 4, 4.6, 2.8, iron)
    for (let j = 0; j < 5; j++) {
      band(3.5 + 4 * j, 3.3 - 0.24 * j, 3.54 - 0.24 * j, 4.02, j % 2 ? red : white)
      for (const angle of [0, PI / 2, PI, PI * 1.5]) {
        const offset = s * (3.4 - 0.24 * j)
        box(
          iron,
          x + sin(angle) * offset,
          y + (3.6 + 4 * j) * s,
          z + cos(angle) * offset,
          0.73 * s,
          1.4 * s,
          0.36 * s,
          0,
          angle,
        )
      }
    }
    band(22, 3.34, 2.18, 1.2, red)
    band(22.7, 3.36, 3.36, 0.24, iron)
    band(23.4, 1.98, 1.98, 1.4, white)
    band(25.2, 1.83, 1.83, 2.2, '#ffca4e')
    band(26.4, 2.33, 2.33, 0.35, iron)
    band(27.6, 0, 2.38, 2.21, red)
    band(29.4, 0.086, 0.12, 2.1, iron)
    for (let i = 0; i < 12; i++) {
      const u = (i * PI) / 6
      for (const [r, v, h] of [
        [3.19, 23.4, 1.3],
        [1.88, 25.2, 2.3],
      ]) {
        box(iron, x + r * s * sin(u), y + v * s, z + r * s * cos(u), 0.14 * s, h * s, 0.14 * s)
      }
    }
    add(new T.TorusGeometry(3.2, 0.08, 4, 24), iron, x, y + 24 * s, z, s, s, s, PI / 2)
  }
  light(-86, 35, -963, 1.75)
  function hut(x: number, y: number, z: number, color: string) {
    box(color, x, y + 2.5, z, 8, 5, 7)
    for (const side of sides) {
      box(iron, x + side * 2.15, y + 5.87, z, 5.3, 0.56, 8.5, 0, 0, -side * 0.48)
      box(white, x + side * 2.15, y + 5.87, z + 4.24, 5.27, 0.48, 0.16, 0, 0, -side * 0.48)
      box(white, x + side * 3.86, y + 2.35, z + 3.47, 0.3, 4.7, 0.31)
      box(white, x + side * 2.32, y + 2.55, z + 3.55, 1.9, 2, 0.15)
      box(iron, x + side * 2.32, y + 2.55, z + 3.66, 1.54, 1.68, 0.1)
    }
    box(iron, x, y + 1.7, z + 3.52, 1.5, 3.4, 0.17)
    box(color, x, y + 4.5, z, 3.62, 3.62, 6.97, 0, 0, PI / 4)
    box('#613d37', x - 2.2, y + 6.36, z - 1.6, 0.84, 2.75, 0.84)
  }
  for (const [s, d, count] of [
    [0, 160, 4],
    [1, 400, 4],
    [0, 660, 5],
    [1, 800, 4],
    [1, -560, 5],
  ]) {
    for (let j = 0; j < count; j++) {
      const [x, , z] = shores[s][(d - start) / step + j][0]
      const offset = x - sides[s] * 3
      box('#b8834b', offset, 2.1, z, 15, 0.79, 14)
      for (const sign of sides) {
        box('#5c4039', offset - sides[s] * 6, 0.7, z + sign * 6, 0.85, 3, 0.85)
      }
      hut(offset, 2.45, z, [red, '#ffa81b', '#ed472b', '#00aeab'][j % 4])
    }
  }
  for (const [x, y, z, r, n] of [
    [-88, 36, -965, 31, 27],
    [100, 13, -1047, 26, 16],
    [-141, 76, -1275, 70, 48],
    [248, 74, -1130, 56, 31],
    [0, 41, -1355, 34, 16],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * PI) / n
      const k = (0.22 + 0.75 * rnd()) * r
      const dx = x + k * cos(a),
        dz = z + 0.78 * k * sin(a),
        h = 6 + rnd() * 10
      if (x === -88 && Math.abs(dx + 86) < 9 && dz > -971) continue
      cone('#12634f', dx, y + h * 0.22 - 3, dz, h * 0.29, h * 1.16, rnd())
      cone('#228057', dx, y + h * 0.55 - 2, dz, h * 0.23, h * 0.93, rnd())
    }
  }
  for (const [x, z] of [
    [95, -1034],
    [106, -1032],
    [-104, -952],
  ])
    hut(x, x < 0 ? 34 : 11, z, red)
  bake(false)
}

function atmosphere(scene: T.Scene) {
  // The dome follows the eye to keep the sun and horizon stable through a dive.
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
     varying vec3 dir;
     void main(){
       dir=position;
       vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
       gl_Position=p.xyww;
     }`,
      fragmentShader: `
     varying vec3 dir;
     void main(){
       vec3 v=normalize(dir);
       float sun=max(dot(v,normalize(vec3(-.185,.122,-1.))),0.);
       vec3 c=mix(vec3(.64,.885,1.),vec3(.032,.431,.96),smoothstep(-.035,.285,v.y));
       c+=vec3(1.,.72,.38)*(.29*pow(sun,15.)+.67*pow(sun,160.)+1.5*smoothstep(.9984,.9989,sun));
       gl_FragColor=vec4(c,1.);
       #include <colorspace_fragment>
     }`,
    }),
  )
  dome.frustumCulled = false
  scene.add(dome)
  const rnd = seeded(28)
  const { tri, bake } = facets(scene)
  const puff = new T.IcosahedronGeometry(1, 1)
  const geom = puff.getAttribute('position')
  for (const [x, y, z, size] of [
    [-238, 350, -795, 58],
    [236, 372, -890, 46],
    [-390, 292, -1350, 75],
    [520, 268, -1230, 71],
    [46, 423, -1540, 68],
    [67, 339, 845, 53],
    [-240, 396, 690, 55],
  ]) {
    for (let i = 0; i < 10; i++) {
      const f = i / 9 - 0.5,
        r = size * (0.21 + 0.51 * rnd()) * (1 - 0.81 * Math.abs(f))
      const cx = x + f * size * 3,
        cz = z + rnd() * size
      const p = (j: number): Point => [
        cx + geom.getX(j) * r * 1.72,
        y + 0.88 * r * (1 + geom.getY(j)),
        cz + r * geom.getZ(j),
      ]
      for (let j = 0; j < geom.count; j += 3) {
        const h = geom.getY(j)
        tri(p(j), p(j + 1), p(j + 2), h < -0.57 ? '#d3ecff' : h < -0.15 ? '#eff6fa' : '#fffcf6', 1.15)
      }
    }
  }
  puff.dispose()
  bake()
}

export function createFjord(scene: T.Scene) {
  scene.fog = new T.FogExp2('#b4def8', 0.00086)
  const sunlight = new T.DirectionalLight('#ffe7bc', 2.42)
  sunlight.position.set(-8, 12, -8)
  const fill = new T.DirectionalLight('#d2f7ff', 0.72)
  fill.position.set(4, 6, 7)
  scene.add(sunlight, fill, new T.HemisphereLight('#fff5e7', '#9ebdd9', 1.62))
  atmosphere(scene)
  const time = { value: 0 }
  mountains(scene)
  slopes(scene)
  water(scene, time)
  falls(scene, time)
  village(scene)
  return (seconds: number) => {
    time.value = seconds
  }
}
