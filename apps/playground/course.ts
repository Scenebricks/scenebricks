import * as T from 'three'
import type { Level, Vec, Box } from '../../packages/core/runtime'
import { scenery, seeded, sky } from './art'
const p = (x: number, y: number, z: number): Vec => ({ x, y, z })
const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  climbable = false,
  rotationX = 0,
): Box => ({ center: p(x, y, z), size: p(w, h, d), climbable, rotationX })

export function course(id: string): Level {
  const spawn: Record<string, Vec> = {
    'wall-climb': p(0, 0.02, 2),
    'rope-swing': p(0, 3.22, -6),
    swimming: p(0, 0.02, -16),
  }
  return {
    spawn: spawn[id] ?? p(0, 0.02, 8),
    boxes: [
      box(0, -2, 3, 24, 4, 24, true),
      box(0, 1.6, -5, 6, 3.2, 8, true),
      box(0, -4, -17, 24, 1, 16),
      box(0, -1.75, -32, 24, 4.5, 14, true),
      box(7, 1, -6, 4, 2, 5, true),
      box(-7, 1, -6, 4, 2, 5, true),
      box(7, 0.77, -0.5, 4, 0.5, 6.34, false, Math.atan(1 / 3)),
      ...Array.from({ length: 8 }, (_, i) =>
        box(-7, (i + 1) * 0.125, 2.125 - i * 0.75, 4, (i + 1) * 0.25, 0.75),
      ),
      box(-4, 0.325, 6, 1.4, 0.65, 1.5, true),
      box(4, 0.5, 4, 1.9, 1, 1.9, true),
      box(6, 1.5, -30, 3, 2, 4, true),
      box(-5, 1.25, -31, 3, 1.5, 4, true),
      ...(id === 'swimming'
        ? [box(0, -1.75, -20, 5, 0.5, Math.hypot(10, 4), false, Math.atan(0.4))]
        : []),
    ],
    water: [box(0, -1.92, -17, 24, 3.5, 16)],
    anchors: [p(0, 10.5, -14), p(-7, 8, -20), p(7, 8, -20)],
  }
}

export function landscape(scene: T.Scene, level: Level, id: string, capture: boolean) {
  const rand = seeded(83)
  const desert = id === 'wall-climb',
    dusk = id === 'double-jump',
    sunset = id === 'rope-swing'
  const alpine = !desert && !dusk && !sunset
  const pine = desert ? '#19706b' : dusk ? '#216065' : '#126357'
  const moss = desert ? '#eeb669' : dusk ? '#87a98e' : '#65ac69'
  const granite = desert ? '#ba5832' : dusk ? '#555b86' : '#30475a'
  const pale = desert ? '#ed8753' : dusk ? '#958eb7' : '#57767a'
  const low = sunset ? '#ffcf93' : dusk ? '#ffcdf0' : desert ? '#ffe4b4' : '#fdedde'
  const high = sunset ? '#cd6871' : dusk ? '#5644c5' : desert ? '#47b8d0' : '#166ec7'
  const haze = sunset ? '#ffc098' : dusk ? '#b695de' : desert ? '#ffdbaf' : '#69b9d8'
  const sun = new T.Vector3(22, 20, -23)
  sky(scene, high, low, new T.Vector3(-8, 8, -50))
  scene.fog = new T.FogExp2(haze, alpine ? 0.024 : 0.019)
  scene.add(new T.HemisphereLight(dusk ? '#ffe3ff' : '#d2e9ff', dusk ? '#ad89df' : '#8f9ed9', 1.49))
  const key = new T.DirectionalLight(sunset ? '#ffb76e' : '#ffe4b8', 3.13)
  key.position.copy(sun)
  key.position.z -= 7
  key.target.position.z = -7
  key.castShadow = true
  key.shadow.mapSize.setScalar(capture ? 2048 : 1024)
  Object.assign(key.shadow.camera, { left: -22, right: 22, bottom: -22, top: 22, near: 2, far: 95 })
  key.shadow.bias = -0.00025
  key.shadow.normalBias = 0.028
  scene.add(key, key.target)
  const { box: b, rock, cone, bake, add } = scenery(scene)
  for (let i = 0; i < 48; i++) {
    const a = rand() * Math.PI * 2,
      d = 47 + rand() * 45,
      x = Math.sin(a) * d,
      z = Math.cos(a) * d
    const height = 10 + rand() * 34
    const width = 12 + rand() * 13
    cone(rand() > 0.5 ? '#506484' : granite, x, 0, z, width, height * 2, a)
    if (!desert) cone('#e1f6ff', x, height * 0.865, z, width * 0.145, height * 0.279, a)
  }
  for (let i = 0; i < 54; i++) {
    const x = rand() * 144 - 72,
      z = rand() * 126 - 75
    rock('#fff4db', x, 14 + rand() * 14, z, 3 + rand() * 11, rand() * 1.65 + 0.35, 3 + rand() * 5)
  }
  bake(false)
  function tree(x: number, y: number, z: number, h: number) {
    const a = rand() * 6
    b('#6c4840', x, y + h * 0.28, z, h * 0.075, h * 0.56, h * 0.075, 0, a)
    cone('#104857', x, y + h * 0.41, z, h * 0.28, h * 0.53, a)
    cone(pine, x, y + h * 0.61, z, h * 0.235, h * 0.49, a + 0.5)
    cone(rand() > 0.6 ? '#4ca77e' : pine, x, y + h * 0.792, z, h * 0.176, h * 0.46, a)
  }
  function island(x: number, z: number, w: number, h: number) {
    const a = rand(),
      s = h + 7
    for (let j = 0; j < 6; j++)
      rock(
        j % 2 ? pale : granite,
        x + (rand() - 0.5) * w,
        ybase() + rand() * 0.5,
        z + (rand() - 0.5) * w,
        w * (0.42 + rand() * 0.38),
        s * (0.38 + rand() * 0.19),
        w * 0.77,
        a + rand(),
        (rand() - 0.5) * 0.27,
      )
    function ybase() {
      return h - s * 0.55
    }
    rock(granite, x, h - s * 0.61, z, w * 0.84, s * 0.67, w * 0.88)
    rock(moss, x, h - 0.65, z, w * 0.8, 1.08, w * 0.76)
    for (let j = 0; j < 6; j++)
      tree(x + (rand() - 0.5) * w, h - 0.66, z + (rand() - 0.5) * w, 1.36 + rand() * 4)
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 10; j++)
      island(side * (25 + rand() * 12), 18 - j * 6, 6 + rand() * 5, 3 + rand() * 11)
    for (let j = 0; j < 6; j++) island(side * (16 + rand() * 4), 9 - j * 8, 4, rand() * 5)
  }
  for (let j = 0; j < 5; j++) island(j * 9 - 18, -48, 7, 3 + rand() * 9)
  bake(false)
  for (const [i, { center: c, size: s, rotationX: a }] of level.boxes.entries()) {
    const lawn = i === 0 || i === 3
    const wall = i === 1
    b(lawn ? granite : wall ? '#426273' : '#b2b7b1', c.x, c.y, c.z, s.x, s.y, s.z, a)
    const top = c.y + s.y / 2
    if (a) {
      for (const side of [-1, 1])
        b('#f29029', c.x + side * (s.x / 2 - 0.15), c.y + 0.24, c.z + 0.09, 0.16, 0.06, s.z, a)
      continue
    }
    if (lawn) {
      b(moss, c.x, top - 0.051, c.z, s.x + 0.18, 0.109, s.z + 0.18)
      for (let j = 0; j < Math.floor(s.z / 2); j++)
        for (let k = -1; k <= 1; k++) {
          b(
            rand() > 0.53 ? '#ded0ad' : '#ebe1c3',
            k * 1.98,
            top - 0.032,
            c.z + s.z / 2 - j * 2 - 1,
            1.957,
            0.09,
            1.968,
          )
        }
      for (const side of [-1, 1]) {
        for (let j = 0; j < 15; j++) {
          const x = side * (10 + rand() * 1.98),
            z = c.z + (rand() - 0.5) * s.z
          rock(
            rand() > 0.5 ? granite : pale,
            x,
            top,
            z,
            rand() * 1.43,
            rand() * 0.98,
            rand() * 1.25,
            rand(),
          )
          if (j % 3 === 0) tree(x, top - 0.24, z, 3 + rand() * 4)
        }
        for (let j = 0; j < 330; j++) {
          const x = side * (3 + rand() * 8),
            z = c.z + (rand() - 0.5) * s.z
          cone(
            j % 6 === 0 ? '#ffe48b' : j % 2 ? '#7cba54' : '#66a954',
            x,
            top + 0.05,
            z,
            0.05 + rand() * 0.084,
            0.12 + rand() * 0.43,
            rand(),
            rand() * 0.5,
          )
        }
      }
    } else if (i !== 2) {
      b('#ebe2ce', c.x, top - 0.062, c.z, s.x + 0.025, 0.129, s.z + 0.025)
      if (s.y > 1.8 && s.z > 2) {
        b('#ff932a', c.x, top - 0.24, c.z, s.x + 0.03, 0.18, s.z + 0.03)
        for (const side of [-1, 1]) {
          b('#15394b', c.x + side * (s.x / 2 - 0.23), c.y, c.z, 0.32, s.y + 0.016, s.z + 0.12)
          b(
            '#39e7db',
            c.x + side * (s.x / 2 - 0.23),
            top - 0.61,
            c.z + s.z / 2 + 0.068,
            0.096,
            0.58,
            0.03,
          )
        }
      }
      if (wall) {
        for (let j = 0; j < 3; j++)
          for (const k of [-1, 1])
            b('#fff2cb', 0.23 * k, 0.85 + j * 0.64, -0.976, 0.61, 0.138, 0.06, 0, 0, -k * 0.54)
        for (let j = 0; j < 5; j++)
          for (const k of [-1, 1]) b('#567181', k * 1.68, 0.3 + j * 0.534, -0.989, 1.37, 0.505, 0.043)
      }
    }
  }
  // A pair of trail flags marks each take-off.
  for (const [x, y, z] of [
    [2.72, 0, 1],
    [2.64, 3.2, -8.4],
    [2.94, 0.5, -26],
    [8.64, 2, -5],
  ]) {
    for (const sign of [-1, 1]) {
      b('#283e48', sign * x, y + 1.55, z, 0.07, 3.1, 0.07)
      b('#ff5e18', sign * (x + 0.425), y + 2.36, z, 0.88, 1.35, 0.055)
      b('#ffbb42', sign * (x + 0.425), y + 1.76, z, 0.88, 0.153, 0.064)
      for (const k of [-1, 1])
        b(
          '#fff5cf',
          sign * (x + 0.425) + k * 0.111,
          y + 2.39,
          z + 0.035,
          0.317,
          0.091,
          0.02,
          0,
          0,
          -k * 0.53,
        )
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 11.28
    b('#35535e', x, 3, -14, 0.49, 13, 0.58)
    b('#ff7c16', x, 9, -14, 0.58, 0.45, 0.65)
    b('#35535e', x, 2.3, -20, 0.43, 11.5, 0.4)
  }
  b('#25424a', 0, 11.47, -14, 23, 0.22, 0.34)
  b('#ff8132', 0, 11.36, -14, 22, 0.09, 0.35)
  for (const a of level.anchors ?? []) {
    if (a.x !== 0) b('#2b4658', Math.sign(a.x) * 9.14, 8, -20, 4.3, 0.084, 0.094)
    add(new T.TorusGeometry(0.58, 0.117, 8, 30), '#ff8010', a.x, a.y, a.z, 1, 1, 1)
    add(new T.OctahedronGeometry(0.28), '#56ffed', a.x, a.y, a.z, 1, 1, 1)
  }
  for (let i = 0; i < 180; i++) {
    const z = rand() * 50 - 35,
      x = (rand() - 0.5) * 40
    if (Math.abs(x) > 12 || (z < -9 && z > -25))
      b('#aafff1', x, -0.128, z, 0.19 + rand() * 0.8, 0.012, 0.044)
  }
  bake()
  const ocean = new T.Mesh(
    new T.PlaneGeometry(190, 190),
    new T.ShaderMaterial({
      transparent: true,
      uniforms: { t: { value: 0 } },
      side: T.DoubleSide,
      vertexShader: `varying vec3 v; uniform float t;void main(){
 vec3 p=position;p.z+=.022*sin(p.x*2.+t)*cos(p.y*3.+t);v=p;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float t; varying vec3 v;
 void main(){
 float wave=sin(v.x*2.+t+cos(v.y*2.3+t))+sin(v.y*6.+t);
 float coast=min(abs(v.y-9.),abs(v.y-25.));
 float foam=1.-smoothstep(.05,.22,coast+wave*.06);
 vec3 c=mix(vec3(.016,.35,.44),vec3(.046,.75,.62),.55+.2*wave);
 gl_FragColor=vec4(mix(c,vec3(.89,1.,.97),clamp(foam+smoothstep(1.89,2.,wave),0.,1.)),.87);
 #include <colorspace_fragment>
 }`,
    }),
  )
  ocean.rotation.x = -Math.PI / 2
  ocean.position.y = -0.17
  scene.add(ocean)
  return (t: number) => {
    ocean.material.uniforms.t.value = t
  }
}
