import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'

type Point = [number, number, number]
type Face = [Point, Point, Point]
const { sin, cos, PI, fround } = Math
const tau = 2 * PI,
  cream = '#fffae8',
  orange = '#ff561e',
  midnight = '#11364c',
  teal = '#0ba79a'

/** Bake a whole set of coloured facets in a single draw. */
function batch(scene: T.Scene) {
  const positions: number[] = [],
    colors: number[] = []
  const tint = new T.Color()
  function tri(a: Point, b: Point, c: Point, color: string, light = 1) {
    positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = tint.set(color).multiplyScalar(light)
    colors.push(r, g, blue, r, g, blue, r, g, blue)
  }
  function quad(a: Point, b: Point, c: Point, d: Point, color: string, light = 1) {
    tri(a, b, c, color, light)
    tri(c, d, a, color, light)
  }
  function bake(offset = 0) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const mesh = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        polygonOffset: offset !== 0,
        polygonOffsetUnits: offset,
      }),
    )
    scene.add(mesh)
    return mesh
  }
  return { tri, quad, bake }
}

/** Barycentric sampling uses the actual rendered Float32 vertices.
 * The broad phase excludes all but the current island on most steps. */
function surface(faces: Face[]) {
  const box = new T.Box3()
  const tmp = new T.Vector3()
  for (const face of faces) for (const p of face) box.expandByPoint(tmp.fromArray(p))
  return (x: number, z: number) => {
    if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) return 0
    for (const [a, b, c] of faces) {
      const dx = x - a[0],
        dz = z - a[2],
        bx = b[0] - a[0],
        bz = b[2] - a[2],
        cx = c[0] - a[0],
        cz = c[2] - a[2]
      const det = bx * cz - bz * cx
      if (Math.abs(det) < 1e-9) continue
      const u = (dx * cz - dz * cx) / det,
        v = (dz * bx - dx * bz) / det
      if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
        return a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v
    }
    return 0
  }
}

/** Every reef starts at its island's last contour. Interpolating offshore
 * distance gives foam, coral and turquoise shoals without any textures. */
function ocean(scene: T.Scene, center: T.Vector3, time: { value: number }) {
  const positions: number[] = [],
    depth: number[] = [],
    border: number[] = []
  function reef(x: number, z: number, r: number, edge: Point[]) {
    const extent = Math.min(90, r * 0.84)
    for (let i = 0; i < edge.length; i++) {
      const a = edge[i],
        b = edge[(i + 1) % edge.length]
      function far([px, , pz]: Point): Point {
        const k = extent / Math.hypot(px - x, pz - z)
        return [px + (px - x) * k, 0, pz + (pz - z) * k]
      }
      positions.push(...a, ...b, ...far(b), ...far(b), ...far(a), ...a)
      depth.push(0, 0, extent, extent, extent, 0)
      border.push(0, 0, 1, 1, 1, 0)
    }
  }
  function paint() {
    const x = center.x,
      z = center.z
    const plane = new T.PlaneGeometry(6800, 6800).rotateX(-PI / 2).translate(x, 0, z)
    plane.setAttribute('shore', new T.Float32BufferAttribute([200, 200, 200, 200], 1))
    plane.setAttribute('border', new T.Float32BufferAttribute(4, 1))
    const shelf = new T.BufferGeometry()
    shelf.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    shelf.setAttribute('shore', new T.Float32BufferAttribute(depth, 1))
    shelf.setAttribute('border', new T.Float32BufferAttribute(border, 1))
    const water = new T.ShaderMaterial({
      uniforms: { time },
      side: T.DoubleSide,
      vertexShader: `
      attribute float shore,border;
      varying vec2 p;
      varying float beach,fade;
      void main(){
        p=position.xz;
        beach=shore;
        fade=border;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      varying float beach,fade;
      uniform float time;
      void main(){
        vec3 view=cameraPosition-vec3(p.x,0.,p.y);
        float d=length(view);
        float bend=sin(.028*p.x+.021*p.y+1.64*cos(.073*p.y))+cos(.041*p.y+1.34*sin(p.x*.063));
        float tide=sin(.42*p.y+.07*p.x+1.35*time+1.61*sin(.21*p.x+time*.24)+bend);
        float chop=.44*tide+.31*sin(1.21*p.x+time*.5+tide+2.3*bend)+.45*cos(p.y*1.81-time*1.5+bend+1.8*sin(.31*p.x));
        float sand=beach+chop+min(1.,beach*.08)*bend*8.;
        float reef=smoothstep(.25,.88,cos(p.y*.27+sin(p.x*.21))+sin(p.x*.37+p.y*.12+2.*bend));
        vec3 deep=mix(vec3(.009,.16,.42),vec3(.006,.41,.53),.5+.25*bend);
        vec3 color=mix(vec3(.26,.94,.73),vec3(.006,.69,.68),smoothstep(0.,17.,sand));
        color=mix(color,vec3(.009,.40,.43),.42*reef*smoothstep(4.,18.,beach));
        color=mix(color,deep,smoothstep(12.,65.,sand));
        float sun=pow(max(dot(normalize(view.xz),normalize(vec2(.45,1.))),0.),24.);
        color+=vec3(.024,.043,.042)*chop;
        color+=vec3(1.,.92,.87)*(.63*smoothstep(1.08,1.19,chop)+.2*sun*smoothstep(.84,1.16,chop));
        float line=abs(beach-5.-.9*sin(time*1.2+bend)+chop*.56);
        float foam=1.-smoothstep(.28,1.8,beach+chop);
        foam+=.61*(1.-smoothstep(.06,.54,line))*smoothstep(-.43,.67,tide);
        color=mix(color,vec3(.9,.99,1.),foam);
        gl_FragColor=vec4(mix(color,vec3(.59,.86,.98),smoothstep(460.,1780.,d)),1.-smoothstep(.15,1.,fade));
        #include <colorspace_fragment>
      }`,
    })
    // The reef and open sea share the same level. Offset the back plane
    // in depth to keep it from competing with the shallows at altitude.
    const background = water.clone()
    background.uniforms.time = time
    background.polygonOffset = true
    background.polygonOffsetUnits = 4
    water.transparent = true
    water.depthWrite = false
    water.forceSinglePass = true
    scene.add(new T.Mesh(plane, background), new T.Mesh(shelf, water))
  }
  return { reef, paint }
}

function archipelago(scene: T.Scene, center: T.Vector3, time: { value: number }) {
  const rnd = seeded(56)
  const { tri, bake } = batch(scene)
  const sea = ocean(scene, center, time)
  const surfaces: ((x: number, z: number) => number)[] = []
  const palms: Point[] = []
  function island(dx: number, dz: number, r: number, h: number, main = false) {
    const x = center.x + dx,
      z = center.z + dz
    const n = main ? 96 : 24
    const faces: Face[] = []
    const flat = main || h < 16
    const profiles = flat
      ? [
          [0.67, 1],
          [0.78, 1],
          [0.835, 0.91],
          [0.86, 0.64],
          [0.96, 0.39],
          [1, 0],
        ]
      : [
          [0.24, 0.97],
          [0.46, 0.61],
          [0.53, 0.49],
          [0.69, 0.13],
          [0.78, 0.09],
          [0.91, 0.019],
          [1, 0],
        ]
    const palette = flat
      ? ['#96cf52', '#88c64c', '#7cb83e', '#aec546', '#ffe4a7', '#ffd289']
      : ['#8ecb4d', '#3f9152', '#51755f', '#596f7c', '#46865c', '#699c43', '#ffdb9a']
    const phase = rnd() * tau
    const points = Array.from({ length: n }, (_, i) => {
      const a = (tau * i) / n
      const wobble = sin(3 * a + phase) * 0.11 + cos(5 * a) * 0.065 + sin(8 * a + phase) * 0.04
      const rough = rnd() * (main ? 0.047 : 0.19)
      return { a, wobble, rough }
    })
    let prev: Point[] = []
    profiles.forEach(([s, y], j) => {
      const row = points.map(({ a, wobble, rough }): Point => {
        const edge = main ? Math.max(0, (s - 0.67) / 0.33) : 1
        const d = s * r * (1 + (wobble + rough) * edge)
        const shoulder = 0.77 + 0.21 * cos(a + phase) + 0.14 * sin(3 * a + phase) + 0.14 * rnd()
        const height = h * y * (flat ? 1 : shoulder)
        return [fround(x + cos(a) * d), fround(height), fround(z + sin(a) * d * (main ? 1.12 : 0.86))]
      })
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n
        const brightness = flat
          ? 0.99 + 0.035 * rnd()
          : 0.71 + 0.36 * rnd() + 0.21 * cos(points[i].a + 2)
        const faceTone =
          !flat && j > 0 && j < 6 && cos(phase + points[i].a * 6) > 0.45 ? palette[j + 1] : palette[j]
        const facet = (a: Point, b: Point, c: Point, light: number) => {
          faces.push([a, b, c])
          tri(a, b, c, faceTone, light)
        }
        if (!j) facet([fround(x), fround(h), fround(z)], row[i], row[k], brightness)
        else {
          facet(prev[i], row[i], row[k], brightness)
          facet(prev[i], prev[k], row[k], brightness * (flat ? 1 : 0.85 + 0.17 * rnd()))
        }
        if (j === 1 && flat && (main ? rnd() < 0.5 : rnd() < 0.36)) {
          const p = row[i]
          const px = 0.81 * (p[0] - x),
            pz = 0.81 * (p[2] - z)
          const inRunway = main && (Math.abs(px) < 24 || (px > 27 && Math.abs(pz) < 50))
          if (!inRunway) palms.push([x + px, p[1], z + pz])
        }
      }
      prev = row
    })
    sea.reef(x, z, r, prev)
    surfaces.push(surface(faces))
  }
  island(0, 0, 110, center.y, true)
  for (const [x, z, r, h] of [
    [-223, 44, 65, 5],
    [213, -6, 42, 3],
    [145, 160, 69, 5],
    [-126, 192, 45, 4],
    [-174, -188, 110, 118],
    [188, -230, 145, 170],
    [34, -288, 62, 5],
    [-362, -10, 80, 110],
    [385, 43, 126, 143],
    [367, 268, 97, 99],
    [-270, 343, 115, 134],
    [91, 428, 127, 160],
    [-355, -296, 126, 262],
    [-70, -489, 160, 237],
    [439, -223, 110, 212],
    [345, -475, 126, 264],
    [117, -586, 106, 189],
  ])
    island(x, z, r, h)
  for (let i = 0; i < 23; i++) {
    const a = (tau * i) / 23
    const d = 995 + 220 * rnd()
    island(cos(a) * d, sin(a) * d, 140 + 150 * rnd(), 150 + 275 * rnd())
  }
  bake()
  sea.paint()
  function floorAt(x: number, z: number) {
    let height = 0
    for (const test of surfaces) height = Math.max(height, test(x, z))
    return height
  }
  return { floorAt, palms }
}

function atmosphere(scene: T.Scene, center: T.Vector3) {
  scene.fog = new T.FogExp2('#bceafb', 0.00072)
  const key = new T.DirectionalLight('#ffdfac', 2.58)
  key.position.set(-7, 10, -6)
  const fill = new T.DirectionalLight('#e6fbff', 0.82)
  fill.position.set(4, 5, 7)
  scene.add(key, fill, new T.HemisphereLight('#fffaed', '#96bad4', 1.65))
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 32, 18),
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
        float sun=max(0.,dot(v,normalize(vec3(-.45,.24,-1.))));
        vec3 color=mix(vec3(.59,.86,.98),vec3(.023,.36,.97),smoothstep(-.035,.38,v.y));
        color=mix(color,vec3(.015,.15,.59),smoothstep(.25,.88,v.y));
        color+=vec3(1.,.67,.29)*(.22*pow(sun,12.)+.71*pow(sun,170.)+1.3*smoothstep(.9984,.9986,sun));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  dome.frustumCulled = false
  scene.add(dome)
  const geo = new T.IcosahedronGeometry(1, 1)
  const positions = geo.getAttribute('position')
  const rnd = seeded(412)
  const { tri, bake } = batch(scene)
  function cloud(x: number, y: number, z: number, size: number) {
    for (let i = 0; i < 8; i++) {
      const t = i / 7 - 0.5
      const r = size * (0.79 - Math.abs(t)) * (0.65 + 0.68 * rnd())
      const cx = x + t * size * 2.84,
        cz = z + size * 0.79 * rnd()
      const p = (j: number): Point => [
        cx + positions.getX(j) * r * 1.29,
        y + Math.max(-0.07, 0.26 + positions.getY(j)) * 0.74 * r,
        cz + r * positions.getZ(j),
      ]
      for (let j = 0; j < positions.count; j += 3) {
        const top = positions.getY(j) + positions.getY(j + 1) + positions.getY(j + 2)
        const light = top - positions.getX(j) - positions.getZ(j)
        const color =
          light < -1.04 ? '#c0d9f4' : light < 0.26 ? '#dae9f9' : light < 1.31 ? '#edf6fc' : '#fffefa'
        tri(p(j), p(j + 1), p(j + 2), color)
      }
    }
  }
  for (let i = 0; i < 19; i++) {
    const a = (tau * i) / 19
    cloud(915 * cos(a), 355 + rnd() * 248, 903 * sin(a), 92 + rnd() * 82)
  }
  for (const [x, y, z, r] of [
    [-224, 308, -98, 74],
    [215, 205, -138, 48],
    [-366, 440, 142, 83],
    [252, 395, 53, 74],
    [-103, 276, 160, 32],
    [97, 326, 208, 24],
    [149, 463, 307, 27],
    [-87, 432, 294, 22],
    [222, 305, 473, 48],
    [411, 348, 199, 48],
  ])
    cloud(x, y, z, r)
  geo.dispose()
  const clouds = bake()
  return (elapsed: number) => clouds.position.set(center.x + 15 * sin(elapsed * 0.081), 0, center.z)
}

function vegetation(scene: T.Scene, palms: Point[]) {
  const rnd = seeded(323)
  const { tri, quad, bake } = batch(scene)
  const shadows = batch(scene)
  // A bowed, segmented trunk and folded leaf blades read even on final approach.
  for (const [x, y, z] of palms) {
    const h = 5.8 + rnd() * 6.2,
      dx = (rnd() - 0.5) * h * 0.39,
      dz = (rnd() - 0.5) * h * 0.36
    function trunk(t: number, i: number): Point {
      const a = (tau * i) / 6,
        r = h * (0.035 - 0.022 * t)
      return [x + dx * t * t + cos(a) * r, y + t * h, z + dz * t * t + sin(a) * r]
    }
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i++) {
        const l = j * 0.25,
          u = l + 0.25
        quad(
          trunk(l, i),
          trunk(u, i),
          trunk(u, i + 1),
          trunk(l, i + 1),
          j % 2 ? '#9b6c48' : '#b37b50',
          0.93 + 0.27 * cos((tau * i) / 6 + 1.83),
        )
      }
    const start = tau * rnd()
    for (let i = 0; i < 11; i++) {
      const a = i * 2.39996 + start,
        length = h * (0.38 + rnd() * 0.14)
      const shadeAt = (s: number, w: number): Point => [
        x + dx + 0.37 * h + length * (s * cos(a) - w * sin(a)),
        y + 0.011,
        z + dz + 0.31 * h + length * (s * sin(a) + w * cos(a)),
      ]
      shadows.quad(shadeAt(0, 0), shadeAt(0.35, 0.13), shadeAt(0.94, 0), shadeAt(0.35, -0.13), '#56903c')
      const color = i < 6 ? '#138653' : '#78bd36'
      function blade(s: number, w: number): Point {
        const side = w * 0.16 * length
        return [
          x + dx + cos(a) * s * length - sin(a) * side,
          y + h + length * (s * (i < 6 ? 0.8 : 1.36) - 1.28 * s * s - 0.125 * Math.abs(w)),
          z + dz + sin(a) * s * length + cos(a) * side,
        ]
      }
      for (const sign of [-1, 1]) {
        const l = blade(0.36, sign),
          r = blade(0.72, sign * 0.59),
          fold = blade(0.47, 0)
        const shade = sign < 0 ? 0.84 : 1.2
        tri(blade(0, 0), l, fold, color, shade)
        tri(l, r, fold, color, shade * 0.89)
        tri(r, blade(1, 0), fold, color, shade * 0.67)
      }
    }
  }
  bake()
  shadows.bake(-1)
}

function target(scene: T.Scene, center: T.Vector3, radius: number) {
  const { tri, quad, bake } = batch(scene)
  const point = (r: number, a: number): Point => [
    center.x + cos(a) * r * radius,
    center.y + 0.022,
    center.z + sin(a) * r * radius,
  ]
  const n = 96
  const rings: [number, string][] = [
    [0.13, '#ffb512'],
    [0.18, midnight],
    [0.4, cream],
    [0.62, '#ff4024'],
    [0.8, cream],
    [0.95, '#fa3813'],
    [1, midnight],
  ]
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      b = (tau * (i + 1)) / n
    let inner = 0
    for (const [outer, color] of rings) {
      if (!inner) tri(point(0, a), point(outer, a), point(outer, b), color)
      else quad(point(inner, a), point(outer, a), point(outer, b), point(inner, b), color)
      inner = outer
    }
    if (i % 4 === 0) {
      const major = i % 24 === 0
      const w = major ? 0.075 : 0.022
      const h = major ? 1.25 : 1.11
      quad(point(1.045, a - w), point(h, a - w), point(h, a + w), point(1.045, a + w), cream)
    }
  }
  return bake(-3)
}

function harbour(scene: T.Scene, center: T.Vector3, shapes: ReturnType<typeof scenery>) {
  const { box, add, rock } = shapes
  const x = center.x,
    z = center.z
  // Low beach buildings give scale to the neighbouring islands.
  for (const [dx, dz] of [
    [-223, 44],
    [145, 160],
    [34, -288],
  ]) {
    for (let i = 0; i < 7; i++) {
      const cx = x + dx + (i % 4) * 13 - 19,
        cz = z + dz + (i < 4 ? -13 : 5)
      box(cream, cx, 7.5, cz, 9, 5, 9)
      const color = [teal, orange, '#fca323', midnight][i % 4]
      for (const side of [-1, 1]) {
        box(color, cx + side * 2.5, 11.05, cz, 5.66, 0.64, 10.5, 0, 0, -side * 0.39)
        box(midnight, cx + side * 2.35, 7.53, cz + 4.54, 2.3, 2.54, 0.1)
      }
      box('#88b441', cx + 2.5, 5.02, cz + 3, 11, 0.03, 10)
      box('#e6b777', cx, 6.84, cz + 4.54, 1.6, 3.7, 0.12)
    }
    box('#ca8851', x + dx, 5.01, z + dz + 15, 55, 0.03, 4)
  }
  // Coastal light and the boats just off the sand bar.
  for (let k = 0; k < 5; k++) {
    add(
      new T.CylinderGeometry(4.3 - k * 0.4, 4.7 - k * 0.4, 5.6, 14),
      k % 2 ? orange : cream,
      x + 213,
      5.8 + 5.6 * k,
      z - 6,
      1,
      1,
      1,
    )
  }
  add(new T.CylinderGeometry(4, 4, 1, 14), midnight, x + 213, 31, z - 6, 1, 1, 1)
  add(new T.CylinderGeometry(2.48, 2.48, 3.8, 14), '#ffb71b', x + 213, 33, z - 6, 1, 1, 1)
  add(new T.ConeGeometry(3.54, 2.63, 14), orange, x + 213, 36, z - 6, 1, 1, 1)
  const sails = batch(scene)
  for (const [dx, dz, angle] of [
    [-128, 97, 0.45],
    [-91, 129, 1.3],
    [108, -73, -0.8],
    [-43, -147, 0.4],
    [201, 77, -0.56],
  ]) {
    const cx = x + dx,
      cz = z + dz
    rock(cream, cx, 0.45, cz, 8.6, 1.83, 2.14, angle)
    box(midnight, cx, 8.4, cz, 0.17, 16.8, 0.17)
    const point = (d: number, h: number): Point => [cx + d * cos(angle), h, cz - d * sin(angle)]
    sails.tri(point(-7.73, 3), point(0, 2.75), point(0, 16.7), cream)
    sails.tri(point(0.6, 14.1), point(0.6, 2.6), point(6, 3), orange)
  }
  sails.bake()
}

function airfield(scene: T.Scene, center: T.Vector3) {
  const shapes = scenery(scene)
  harbour(scene, center, shapes)
  const { box, rock, add, bake } = shapes
  const { x, y, z } = center
  // Offset the grass and markings in depth to avoid flicker at exit altitude.
  const runway = batch(scene),
    stripes = batch(scene)
  function lane(cx: number, cz: number, w: number, d: number, grass?: string) {
    const px = x + 36 + cx,
      pz = z + cz
    const row = grass ? runway : stripes
    row.quad(
      [px - w, y, pz - d],
      [px + w, y, pz - d],
      [px + w, y, pz + d],
      [px - w, y, pz + d],
      grass ?? cream,
    )
  }
  for (let i = 0; i < 16; i++) {
    lane(0, 6 * i - 45, 7, 3, i % 2 ? '#76ab45' : '#679e42')
    if (i % 2 === 0) lane(0, 6 * i - 42, 0.35, 2.5)
    for (const side of [-1, 1]) {
      lane(side * 6.6, 6 * i - 45, 0.2, 2.96)
      if (i % 3 === 0) box(orange, x + 36 + side * 7.2, y + 0.35, z + 6 * i - 45, 0.23, 0.7, 0.23)
    }
  }
  for (const sign of [-1, 1]) for (let i = -4; i <= 4; i++) lane(i * 1.4, sign * 44, 0.38, 2.1)
  runway.bake(-2)
  stripes.bake(-4)
  // Two curved-roof hangars and the control tower beside the strip.
  for (const [cx, cz] of [
    [x + 56, z - 22],
    [x + 56, z + 8],
  ]) {
    box('#bbbeae', cx, y, cz + 4, 21, 0.055, 28)
    box('#fff4de', cx, y + 2.6, cz, 17, 5.2, 16)
    for (let i = 0; i < 8; i++) {
      add(
        new T.CylinderGeometry(1, 1, 1, 16, 1, false, -PI / 2, PI),
        i % 2 ? '#e25e2e' : '#f27132',
        cx,
        y + 5.21,
        cz - 7 + 2 * i,
        9,
        2.01,
        3.74,
        -PI / 2,
      )
    }
    box(midnight, cx, y + 2.31, cz + 8.04, 12.7, 4.64, 0.14)
    for (const side of [-1, 1]) {
      box(teal, cx + side * 6.9, y + 2.36, cz + 8.22, 2.2, 4.73, 0.23)
      for (let i = 0; i < 5; i++)
        box('#315666', cx + side * 8.55, y + 3.57, cz - 6 + i * 3, 0.2, 1.09, 2.5)
    }
  }
  box(cream, x + 52, y + 4.8, z + 32, 3.9, 9.6, 4.8)
  for (const [height, color, size, thickness] of [
    [9.9, orange, 7, 0.69],
    [11.68, midnight, 6, 3],
    [13.27, cream, 7, 0.6],
  ] as const)
    box(color, x + 52, y + height, z + 32, size, thickness, size)
  for (let i = -1; i <= 1; i++) {
    box(cream, x + 52 + 2.8 * i, y + 11.5, z + 32, 0.18, 3, 6.12)
    box(cream, x + 52, y + 11.5, z + 32 + 2.8 * i, 6.12, 3, 0.18)
  }
  box(midnight, x + 52, y + 15, z + 32, 0.18, 3, 0.18)
  rock(orange, x + 52, y + 16.5, z + 32, 0.36, 0.38, 0.36)
  // Broad contact shadows baked into the level landing field.
  for (const dz of [-22, 8]) box('#637b52', x + 60, y + 0.016, z + dz + 3, 18, 0.04, 18)
  box('#6d9a41', x + 56, y + 0.02, z + 35, 14, 0.03, 7, 0, -0.59)
  const random = seeded(841)
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    if (Math.abs(cos(a)) < 0.32 || cos(a) > 0.55 || random() < 0.18) continue
    const base = 54 + random() * 14
    for (let j = 0; j < 5; j++) {
      const r = base + random() * 7
      const h = 1 + random() * 2.65
      rock(
        j % 2 ? '#398a49' : '#6bac34',
        x + r * cos(a),
        y,
        z + 1.08 * r * sin(a) + j,
        h * 1.34,
        h,
        h * 1.26,
        a,
      )
    }
  }
  // The windsock is a single strip with shared seams.
  const poleX = x - 24,
    poleZ = z - 8
  box('#679337', poleX + 2.1, y + 0.003, poleZ + 1.65, 5.28, 0.014, 0.16, 0, -0.66)
  for (let i = 0; i < 8; i++)
    add(
      new T.CylinderGeometry(0.102, 0.102, 1, 8),
      i % 2 ? cream : orange,
      poleX,
      y + i + 0.5,
      poleZ,
      1,
      1,
      1,
    )
  box(midnight, poleX, y + 0.17, poleZ, 1.2, 0.34, 1.2)
  bake(false)
  const sock = batch(scene)
  function shell(t: number, i: number): Point {
    const a = (tau * i) / 12,
      r = 0.65 - 0.4 * t
    return [0.14 + 4.2 * t, cos(a) * r - 0.61 * t * t, sin(a) * r]
  }
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 12; i++) {
      const lo = j / 7,
        hi = lo + 1 / 7
      sock.quad(
        shell(lo, i),
        shell(hi, i),
        shell(hi, i + 1),
        shell(lo, i + 1),
        j % 2 ? cream : orange,
        0.94 + 0.19 * cos((tau * i) / 12),
      )
    }
  const flag = sock.bake()
  flag.position.set(poleX, y + 7.65, poleZ)
  return (elapsed: number) =>
    flag.rotation.set(
      0,
      2.8 + 0.12 * sin(elapsed * 2),
      0.08 * sin(elapsed * 4) + 0.03 * sin(elapsed * 11),
    )
}

/** Sea level is zero. Scenery, clouds and airfield markings are visual only. */
export function createIslands(scene: T.Scene, center: T.Vector3, radius: number) {
  const time = { value: 0 }
  const clouds = atmosphere(scene, center)
  const { floorAt, palms } = archipelago(scene, center, time)
  vegetation(scene, palms)
  const flag = airfield(scene, center)
  const mark = target(scene, center, radius)
  function update(elapsed: number, showTarget: boolean) {
    time.value = elapsed
    mark.visible = showTarget
    flag(elapsed)
    clouds(elapsed)
  }
  update(0, true)
  return { update, floorAt }
}
