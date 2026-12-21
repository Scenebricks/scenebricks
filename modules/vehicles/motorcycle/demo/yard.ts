import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { PI, cos, sin } = Math
const gold = '#ffbc46',
  chalk = '#f5ebcf',
  orange = '#ec643d',
  navy = '#223749',
  steel = '#455c70',
  teal = '#168285',
  gray = '#657487'
type Point = [number, number, number]
function randomSource() {
  let seed = 942
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
function texture(ctx: CanvasRenderingContext2D) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function apron(scene: T.Scene) {
  const rng = randomSource()
  const pavement = canvas(512, 512)
  const pixels = pavement.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = 88 + (rng() - 0.5) * 31 + (rng() - 0.5) * 19
    pixels.data[i] = v - 8
    pixels.data[i + 1] = v + 3
    pixels.data[i + 2] = v + 13
    pixels.data[i + 3] = 255
  }
  pavement.putImageData(pixels, 0, 0)
  pavement.strokeStyle = '#202b3644'
  pavement.lineWidth = 2
  pavement.strokeRect(0, 0, 512, 512)
  pavement.strokeStyle = '#71849052'
  pavement.strokeRect(3, 3, 506, 506)
  for (let i = 0; i < 1500; i++) {
    pavement.fillStyle = rng() < 0.5 ? '#b1b3b339' : '#38404f51'
    pavement.fillRect(rng() * 512, rng() * 512, 1 + rng(), 1 + rng() * 2)
  }
  const road = texture(pavement)
  road.wrapS = road.wrapT = T.RepeatWrapping
  road.repeat.set(17, 21)
  const ground = new T.PlaneGeometry(170, 210).rotateX(-PI / 2)
  const floor = new T.Mesh(ground, new T.MeshStandardMaterial({ map: road, roughness: 0.89 }))
  floor.receiveShadow = true
  scene.add(floor)

  // Paint follows world coordinates. Narrow rings, short stripes and ghost
  // rubber arcs give the rider speed cues without adding collision hazards.
  const ctx = canvas(2048, 2048)
  ctx.scale(2048 / 170, 2048 / 210)
  ctx.translate(85, 105)
  const fill = (c: string, x: number, z: number, w: number, h: number) => {
    ctx.fillStyle = c
    ctx.fillRect(x, z, w, h)
  }
  function ring(x: number, z: number, r: number, w: number, c: string, angle = 0, length = 2 * PI) {
    ctx.beginPath()
    ctx.arc(x, z, r, angle, angle + length)
    ctx.lineWidth = w
    ctx.strokeStyle = c
    ctx.stroke()
  }
  const label = (text: string, x: number, z: number, size: number, c: string) => {
    ctx.font = '900 ' + size + 'px Arial'
    ctx.textAlign = 'center'
    ctx.fillStyle = c
    ctx.fillText(text, x, z)
  }
  ctx.globalAlpha = 0.87
  ctx.strokeStyle = gold
  ctx.lineWidth = 0.33
  ctx.strokeRect(-82, -102, 164, 204)
  for (const side of [-1, 1]) {
    for (let i = -50; i <= 50; i++) fill(chalk, side * 80, i * 2, 0.7, 0.22)
    for (let i = -40; i <= 40; i++) fill(chalk, i * 2, side * 100, 0.23, 0.95)
    fill(chalk, side * 4.9, -7, 0.15, 99)
    fill(gold, side * 5.5, -7, 0.29, 99)
    for (let j = -1; j < 17; j++) {
      fill(chalk, side * 3.94, j * 5.25, 0.22, 1.91)
      fill(gold, side * 5.17, j * 5.25, 0.4, 2.4)
    }
    for (let i = 0; i < 15; i++) {
      fill(chalk, side < 0 ? -55 : 47, 34 + 3 * i, 8, 0.157)
    }
    fill(chalk, side * 47, 34, 0.15, 42)
    for (let j = 0; j < 4; j++) {
      fill(gold, side * 62, -88 + j * 5.4, 2, 3.9)
      fill(chalk, side * 65, -88 + j * 5.4, 0.4, 3.9)
    }
  }
  for (const z of [7, 23, 59, 88]) {
    for (const offset of [0, 0.84]) {
      ctx.beginPath()
      ctx.moveTo(-1.2, z + offset)
      ctx.lineTo(0, z + offset - 0.76)
      ctx.lineTo(1.2, z + offset)
      ctx.lineWidth = 0.23
      ctx.strokeStyle = z === 23 ? gold : chalk
      ctx.stroke()
    }
  }
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 20; i++)
      fill((i + j) % 2 === 0 ? chalk : navy, -4.9 + 0.49 * i, 29 + j * 0.49, 0.49, 0.49)
  }
  label('07', 0, 34.1, 4, gold)
  label('RUN UP', 0, 36.2, 1.42, chalk)
  label('LIFT', 0, 18, 2.25, chalk)
  label('P I E R    0 7', 0, 85, 2.27, chalk)
  for (const [x, z, r] of [
    [12, -21, 15],
    [-35, -36, 22],
    [36, 18, 12],
    [-29, 19, 10],
    [32, -60, 14],
  ]) {
    ring(x, z, r, 0.25, chalk)
    ring(x, z, r + 0.65, 0.46, gold)
    ring(x, z, r * 0.41, 0.14, chalk)
    for (let i = 0; i < 24; i++) {
      ring(x, z, r - 0.82, 0.34, i % 2 === 0 ? orange : chalk, (i * PI) / 12, 0.153)
    }
    ring(x, z, 1.62, 0.18, gold)
    const labelNumber = r === 15 ? '01' : r === 22 ? '02' : r === 12 ? '03' : r === 10 ? '04' : '05'
    label(labelNumber, x, z + 0.71, 2, gold)
    for (let j = 0; j < 23; j++) {
      ring(
        x + rng() * 4 - 2,
        z + rng() * 4 - 2,
        2 + rng() * (r - 0.4),
        0.15 + rng() * 0.26,
        '#14212d35',
        rng() * PI * 2,
        0.45 + 3.8 * rng(),
      )
    }
  }
  for (const x of [-3.2, -2.85, 1.7, 1.44]) {
    ctx.strokeStyle = '#171e2539'
    ctx.lineWidth = 0.23
    ctx.beginPath()
    ctx.moveTo(x, 40)
    ctx.bezierCurveTo(x - 1, 17, x + 2, 0, x + 1, -5)
    ctx.stroke()
  }
  const paint = new T.Mesh(
    ground,
    new T.MeshStandardMaterial({
      map: texture(ctx),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  paint.receiveShadow = true
  paint.renderOrder = 1
  scene.add(paint)
}

function skyAndSea(scene: T.Scene) {
  scene.background = new T.Color('#ffdbc7')
  scene.fog = new T.FogExp2('#ffdbc7', 0.0047)
  const sky = new T.Mesh(
    new T.SphereGeometry(410, 42, 26),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
     varying vec3 v;
     void main(){
       vec3 d=normalize(v);
       vec3 horizon=vec3(1.,.599,.355);
       vec3 c=mix(horizon,vec3(.251,.676,.838),smoothstep(-.01,.34,d.y));
       c=mix(c,vec3(.092,.312,.636),smoothstep(.25,1.,d.y));
       float sun=length(d-normalize(vec3(-.41,.22,-.83)));
       c+=vec3(1.,.48,.127)*(.081/(sun+.035)+.75*(1.-smoothstep(.059,.062,sun)));
       gl_FragColor=vec4(c,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)
  const sea = new T.Mesh(
    new T.PlaneGeometry(740, 740).rotateX(-PI / 2),
    new T.MeshStandardMaterial({ color: '#27819a', roughness: 0.36 }),
  )
  sea.position.y = -1.34
  sea.receiveShadow = true
  scene.add(sea)
  return sky
}

// Batch buildings and deck furniture into one opaque draw for each zone.
function scenery(scene: T.Scene) {
  const rng = randomSource()
  const parts: T.BufferGeometry[] = []
  function add(c: string, g: T.BufferGeometry, x: number, y: number, z: number) {
    const geometry = g.index ? g.toNonIndexed() : g
    geometry.translate(x, y, z)
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    const tint = new T.Color(c)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    geometry.deleteAttribute('uv')
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geometry)
    if (g !== geometry) g.dispose()
  }
  function box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    add(c, new T.BoxGeometry(w, h, d).rotateY(yaw), x, y, z)
  }
  function beam(c: string, a: Point, b: Point, size: number) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a))
    const g = new T.BoxGeometry(size, dir.length(), size).applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
    )
    add(c, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  }
  function bake(shadows: boolean) {
    const env = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83 }),
    )
    env.castShadow = env.receiveShadow = shadows
    scene.add(env)
    for (const p of parts) p.dispose()
    parts.length = 0
  }
  for (let i = 0; i < 44; i++) {
    const angle = (i * PI) / 22
    const c = ['#7290a3', '#5f8598', '#698192', '#7a9bad'][i % 4]
    const h = 26 + rng() * 41
    add(c, new T.ConeGeometry(28 + rng() * 36, h, 6), 238 * cos(angle), h * 0.5 - 12, 238 * sin(angle))
  }
  for (let i = 0; i < 62; i++) {
    const angle = 0.03 + i * 0.069
    const x = 182 * cos(angle),
      z = 182 * sin(angle)
    const h = 5 + 48 * rng() ** 2,
      w = 6 + 8 * rng()
    box([steel, '#94b2be', '#657682', '#76979e'][i % 4], x, h * 0.5 - 1, z, w, h, w)
    box(gray, x, h - 1, z, w * 0.62, 4, w * 0.55)
    if (h > 38) box(navy, x, h + 2, z, 0.34, 13, 0.34)
    for (let j = 2; j < h - 2; j += 3.4) box(i % 5 === 0 ? gold : gray, x, j, z, w + 0.26, 0.7, w + 0.26)
  }
  // A cable-stayed bridge spans the harbor entrance.
  const bx = -117
  box(steel, bx, 12, 0, 10, 2.15, 358)
  box(chalk, bx, 13, 0, 11, 0.51, 358)
  for (const z of [-69, 58]) {
    for (const s of [-1, 1]) {
      box(orange, bx + 5.6 * s, 23, z, 2.3, 50, 3.1)
      box(chalk, bx + 5.6 * s, 46, z, 2.45, 1, 3.2)
      for (const side of [-1, 1])
        for (let i = 1; i <= 7; i++) {
          beam(
            chalk,
            [bx + 5.6 * s, 46 - i * 0.75, z],
            [bx + 5.6 * s, 13, z + side * (5 + 7.7 * i)],
            0.19,
          )
        }
    }
    for (const y of [9, 27, 42]) box(orange, bx, y, z, 13, 2, 3)
    box(gray, bx, 1, z, 18, 9, 8)
  }
  // Float buoys and little streaks of light in the water.
  for (let i = 0; i < 720; i++) {
    const angle = rng() * PI * 2,
      r = 91 + 99 * rng()
    box(
      i % 3 === 0 ? '#57afba' : '#6bbcc7',
      cos(angle) * r,
      -1.304,
      sin(angle) * r,
      1 + 4 * rng(),
      0.027,
      0.18,
    )
  }
  for (let i = 0; i < 110; i++) {
    const angle = (i * PI) / 55
    const w = 14 + rng() * 10
    const x = 178 * cos(angle),
      z = 178 * sin(angle)
    const cloud = new T.SphereGeometry(1, 8, 4).scale(w, 1.5 + rng() * 2, 7 + rng() * 13)
    if (i % 17 < 9) add('#ffe8d4', cloud, x, 46 + 13 * sin(angle * 7) + rng() * 4, z)
    else cloud.dispose()
  }
  bake(false)

  const doors = [teal, orange, gold, steel, '#3465a2', '#cd5440']
  function container(x: number, y: number, z: number, n: number, along: boolean) {
    const shade = doors[n % doors.length]
    function piece(color: string, dx: number, dy: number, dz: number, w: number, h: number, d: number) {
      if (along) box(color, x + dz, y + dy, z + dx, d, h, w)
      else box(color, x + dx, y + dy, z + dz, w, h, d)
    }
    piece(shade, 0, 1.32, 0, 11.96, 2.64, 2.51)
    for (const side of [-1, 1]) {
      for (let i = -5.7; i <= 5.8; i += 0.59) piece(shade, i, 1.3, 1.26 * side, 0.18, 2.37, 0.091)
      for (let i = -1; i <= 1; i++) piece(steel, 6 * side, 1.32, 0.8 * i, 0.135, 2.5, 0.11)
      for (const dy of [0.09, 2.55]) piece(navy, 0, dy, 1.27 * side, 12, 0.13, 0.1)
      piece(chalk, 3.8, 1.82, 1.32 * side, 2.15, 0.6, 0.08)
      piece(steel, 3.8, 1.82, 1.37 * side, 1.72, 0.23, 0.06)
    }
  }
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 1 + ((i + 2) % 4); j++) {
      if (i !== 4 && i !== 9) container(-73.5 + i * 12.22, 2.72 * j, 109, i + j * 2, false)
      if (i % 6 < 4) container(89, 2.72 * j, -75 + i * 12.26, i * 3 + j, true)
      if (i % 5 < 3) container(-73 + i * 12.2, 2.72 * j, -111, i + j + 2, false)
    }
  }
  // Luffing gantry cranes, cable reels and clearance lights
  function crane(x: number, z: number, s: number) {
    for (const side of [-1, 1]) {
      const cz = z + side * 4
      for (const d of [-1, 1]) {
        box(navy, x + 7 * d, 0.9, cz, 4, 2.2, 2)
        beam(orange, [x + 7 * d, 1, cz], [x + 4 * d, 26, cz], 1.56)
        beam(chalk, [x + 4 * d, 26, cz], [x, 41, cz], 1)
        beam(orange, [x, 41, cz], [x + 29 * s, 27, cz], 0.18)
        beam(navy, [x, 41, cz], [x - 15 * s, 27, cz], 0.18)
      }
      box(orange, x + 8 * s, 26, cz, 52, 2, 1)
      box(chalk, x + 8 * s, 27.36, cz, 52, 0.7, 1)
      beam(orange, [x - 5, 14, cz], [x + 5, 26, cz], 0.77)
      beam(orange, [x + 5, 14, cz], [x - 5, 26, cz], 0.77)
    }
    for (const y of [12, 25, 41]) {
      box(orange, x, y, z, 13, 1.6, 10)
    }
    box(navy, x - 9 * s, 28.6, z, 7, 5, 8.2)
    box(chalk, x - 9 * s, 30.6, z, 7.3, 1.7, 8.6)
    box(gold, x + 18 * s, 25, z, 4, 3, 9)
    for (const side of [-1, 1]) box(navy, x + 18 * s, 20, z + side * 1.6, 0.15, 9, 0.15)
    box(gold, x + 18 * s, 15.5, z, 2.2, 1, 6)
  }
  crane(48, -118, -1)
  crane(-37, -114, -1)
  crane(102, 19, -1)
  crane(-48, 118, -1)
  for (const s of [-1, 1]) {
    // Modular safety rail around the perimeter, alternating diagonal reflectors.
    for (const cross of [false, true]) {
      const offset = cross ? 105 : 85,
        limit = cross ? 85 : 105
      for (let j = -limit + 2.5; j < limit; j += 5) {
        const n = (j + limit - 2.5) / 5
        const x = cross ? j : s * offset,
          z = cross ? s * offset : j
        const bar = (c: string, y: number, w: number, h: number, d: number) =>
          box(c, x, y, z, cross ? w : d, h, cross ? d : w)
        bar((n + 1) % 2 ? chalk : orange, 0.41, 4.94, 0.82, 0.53)
        bar(steel, 0.1, 4.96, 0.2, 0.73)
        bar(navy, 0.77, 0.98, 0.1, 0.55)
        bar(gold, 0.77, 0.57, 0.11, 0.58)
        if (n % 5 === 2) {
          bar(steel, 5, 0.18, 10, 0.18)
          bar(steel, 10, 3.9, 0.96, 0.4)
          bar(chalk, 10, 3.74, 0.8, 0.49)
          bar(gold, 1.5, 0.24, 1.3, 0.26)
        }
      }
    }
  }
  // Trackside banners and flags sit beyond the physical barriers.
  for (let i = 0; i < 12; i++) {
    const x = 9 * i - 48
    box(navy, x, 3.15, -106, 0.12, 6.3, 0.12)
    box(i % 2 ? orange : teal, x + 1.2, 5.48, -106, 2.4, 1.34, 0.066)
    box(chalk, x + 1.12, 5.48, -105.94, 1.47, 0.33, 0.067)
  }
  bake(true)
}

function trackSigns(scene: T.Scene) {
  const backing = canvas(1024, 192)
  const g = backing
  g.fillStyle = navy
  g.fillRect(0, 0, 1024, 192)
  g.fillStyle = gold
  g.fillRect(0, 0, 237, 192)
  g.font = '900 166px Arial'
  g.fillStyle = navy
  g.fillText('07', 25, 156)
  g.font = '900 italic 100px Arial'
  g.fillStyle = chalk
  g.fillText('HARBOR RUN', 297, 109)
  g.fillStyle = '#49ebcf'
  g.font = 'bold 34px Arial'
  g.fillText('O P E N   M E C H A N I C S', 308, 163)
  const sign = new T.Mesh(new T.PlaneGeometry(20, 3.75), new T.MeshStandardMaterial({ map: texture(g) }))
  for (const side of [-1, 1]) {
    const board = sign.clone()
    board.position.set(-side * 48, 3.1, side * 106)
    board.rotation.y = side > 0 ? PI : 0
    scene.add(board)
  }
}

export function createYard(scene: T.Scene) {
  const sky = skyAndSea(scene)
  apron(scene)
  scenery(scene)
  trackSigns(scene)
  const sun = new T.DirectionalLight('#ffdbad', 2.54)
  const fill = new T.HemisphereLight('#f2fdff', '#d6ced7', 1.85)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00011
  sun.shadow.normalBias = 0.022
  sun.shadow.radius = 2
  Object.assign(sun.shadow.camera, { left: -16, right: 16, bottom: -16, top: 16, near: 0.15, far: 132 })
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target, fill)
  const offset = new T.Vector3(-32, 37, -38)
  return {
    update(position: T.Vector3, _time: number) {
      sky.position.copy(position)
      sun.position.copy(position).add(offset)
      sun.target.position.copy(position)
    },
  }
}
