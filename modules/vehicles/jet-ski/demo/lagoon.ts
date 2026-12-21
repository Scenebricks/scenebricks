import * as T from 'three'
import { sky, scenery, seeded } from '../../../../apps/playground/art'
import { gates, islands } from './run'
import type { JetSki } from '../index'

function sea(scene: T.Scene, ski: JetSki) {
  const uniforms = {
    time: { value: 0 },
    height: { value: 0.32 },
    hull: { value: new T.Vector4() },
    reefs: { value: islands.map(([x, z, r]) => new T.Vector3(x, z, r)) },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
 uniform float time;
 uniform float height;
 uniform vec3 reefs[${islands.length}];
 varying vec3 p;
 varying vec3 n;
 varying float depth;
 void main(){
   p=position;
   vec3 a=vec3(.24*p.x+.43*p.z-1.85*time,.61*p.x-.28*p.z+1.33*time,.77*p.z-.87*p.x-2.34*time);
   p.y=height*dot(vec3(.6,.28,.12),sin(a));
   vec3 deriv=height*vec3(.6,.28,.12)*cos(a);
   n=normalize(vec3(-dot(deriv,vec3(.24,.61,-.87)),1.,-dot(deriv,vec3(.43,-.28,.77))));
   depth=45.;
   for(int i=0;i<${islands.length};i++){
     depth=min(depth,distance(p.xz,reefs[i].xy)-reefs[i].z);
   }
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
    fragmentShader: `
 uniform float time;
 uniform vec4 hull;
 varying vec3 p;
 varying vec3 n;
 varying float depth;
 void main(){
   vec2 q=p.xz;
   vec3 eye=normalize(cameraPosition-p);
   float d=distance(p,cameraPosition);
   float ripple=sin(q.x*4.+q.y*2.+sin(q.x*11.-time*3.3)+time*2.)*.031;
   float chop=sin(q.y*11.+time*2.+sin(q.x*5.))*.023;
   vec3 normal=normalize(n+vec3(ripple,0.,chop)*max(0.,1.-d*.02));
   float edge=depth+p.y*.8+.35*sin(q.x*1.7+time)+.16*cos(q.y*2.7);
   float sand=1.-smoothstep(1.,19.,edge);
   vec3 col=mix(vec3(.005,.31,.515),vec3(.043,.82,.65),sand);
   float cloud=.5+.5*sin(q.x*.63+sin(q.y*.28)+.11*time)*sin(q.y*.54+.87*sin(q.x*.38)+.3*time);
   col*=.86+.21*cloud;
   col+=n.z*.39+vec3(.08,.068,.012)*(p.y+.07);
   float fresnel=pow(clamp(1.-dot(normal,eye),0.,1.),3.);
   col=mix(col,vec3(.64,.916,1.),fresnel*.67);
   float grid=sin(q.x*3.1+sin(4.*q.y+time))+sin(q.y*3.+sin(q.x*2.8+time*.67));
   col+=.04*sand*smoothstep(1.18,1.8,grid);
   float glint=dot(reflect(-eye,normal),normalize(vec3(.34,.67,-.75)));
   col+=vec3(.91,.86,.83)*smoothstep(.988,1.,glint);
   col+=vec3(.36)*smoothstep(.125,.148,abs(n.z)+chop)*smoothstep(1.35,1.94,grid);
   float foam=1.-smoothstep(.25,.83,edge);
   foam+=.49*(1.-smoothstep(.02,.18,abs(edge-1.14-.24*sin(time*2.+q.x*3.))));
   col=mix(col,vec3(.83,1.,1.),clamp(foam,0.,1.));
   vec2 local=mat2(hull.w,hull.z,-hull.z,hull.w)*(q-hull.xy);
   float contact=length(local*vec2(1.7,.6));
   col*=.4+.6*smoothstep(.38,1.95,contact);
   float rim=smoothstep(.80,1.,contact)*(1.-smoothstep(.98,1.2,contact));
   col+=.22*rim*(.55+.3*grid);
   col=mix(col,vec3(.59,.83,.94),smoothstep(55.,187.,d));
   gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
 `,
  })
  const geometry = new T.PlaneGeometry(410, 410, 368, 368)
  geometry.rotateX(-Math.PI / 2).translate(40, 0, -27)
  const water = new T.Mesh(geometry, material)
  scene.add(water)
  return (t: number, h: number) => {
    const s = ski.state
    uniforms.hull.value.set(s.position.x, s.position.z, Math.sin(s.heading), Math.cos(s.heading))
    uniforms.time.value = t
    uniforms.height.value = h
  }
}

export function lagoon(scene: T.Scene, ski: JetSki) {
  const rand = seeded(71),
    tau = 2 * Math.PI
  const sun = new T.Vector3(-33, 56, 12)
  sky(scene, '#318be3', '#dafafd', sun)
  scene.fog = new T.FogExp2('#bce6f1', 0.0097)
  scene.add(new T.HemisphereLight(0xfffaff, 0x8fd8ec, 1.95))
  const light = new T.DirectionalLight('#fff4cf', 2.26)
  light.position.copy(sun)
  light.castShadow = true
  light.shadow.mapSize.set(1536, 1536)
  Object.assign(light.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 118 })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias = 0.022
  light.shadow.bias = -0.00031
  scene.add(light, light.target)
  const water = sea(scene, ski)
  const a = scenery(scene)
  const cylinder = (
    color: string,
    x: number,
    y: number,
    z: number,
    r1: number,
    r2: number,
    h: number,
    sides = 12,
  ) => {
    a.add(new T.CylinderGeometry(r1, r2, h, sides), color, x, y, z, 1, 1, 1)
  }
  function palm(x: number, y: number, z: number, size: number) {
    const angle = rand() * tau
    const dx = Math.sin(angle),
      dz = Math.cos(angle)
    for (let i = 0; i < 8; i++) {
      const d = i * 0.087 * size
      a.add(
        new T.CylinderGeometry(0.146, 0.17, 1, 6),
        i % 2 ? '#a56540' : '#ba8253',
        x + dx * d,
        y + 0.62 * i * size,
        z + dz * d,
        size,
        0.707 * size,
        size,
        0.14 * dz,
        0,
        -0.14 * dx,
      )
    }
    x += 0.69 * size * dx
    z += 0.69 * size * dz
    y += 4.77 * size
    for (let j = 0; j < 10; j++) {
      const h = (j * tau) / 10 + angle,
        c = Math.cos(h),
        s = Math.sin(h),
        hue = ['#137b52', '#4ea840', '#a1ce48', '#19864f'][j % 4]
      const lift = j % 2 === 0 ? 0.36 : 0.06
      // Fold each frond down from a raised centre rib.
      const p = (u: number, v: number) => {
        const width = 0.484 * Math.sin(u * Math.PI) * v,
          f = u * (2.51 + lift)
        return [
          f * c - s * width,
          Math.sin(u * 2.9) * (0.52 + lift) +
            2.38 * u * (lift - 0.25) -
            u * u * 0.74 -
            Math.abs(width) * 0.71,
          f * s + c * width,
        ]
      }
      const positions: number[] = []
      for (const side of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const l = i / 5,
            r = (i + 1) / 5
          for (const vertex of [p(l, 0), p(l, side), p(r, 0), p(l, side), p(r, side), p(r, 0)])
            positions.push(...vertex)
        }
      const leaf = new T.BufferGeometry()
      leaf.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      leaf.computeVertexNormals()
      a.add(leaf, hue, x, y, z, size, size, size)
    }
    a.rock('#d48c32', x, y - 0.14, z, 0.48 * size, 0.46 * size, 0.48 * size)
  }
  for (const [k, [x, z, r]] of islands.entries()) {
    cylinder('#f9d38c', x, -0.43, z, r * 0.84, r * 1.13, 2.7, 28)
    cylinder('#e1b47c', x, 0.75, z, r * 0.65, r * 0.77, 0.94, 18)
    cylinder('#91bc43', x, 0.986, z, r * 0.64, r * 0.712, 0.73, 18)
    const rise = k === 0 ? 1.54 : 1
    for (let i = 0; i < 16; i++) {
      const angle = rand() * tau
      const dist = rand() * 0.464 * r
      const w = 1.67 + rand() * 2.17
      const h = rise * (2 + rand() * 5) * (1.2 - dist / r)
      const bx = x + dist * Math.sin(angle),
        bz = z + dist * Math.cos(angle)
      a.rock(i % 2 ? '#738574' : '#82745c', bx, 1.4, bz, w, h, w, angle)
      a.rock(i % 2 ? '#629536' : '#86a831', bx, 1.55 + h * 0.59, bz, w * 0.91, h * 0.49, w * 0.91, angle)
    }
    for (let i = 0; i < 12; i++) {
      const angle = (tau * i) / 12 + rand() * 0.24,
        rad = r * (0.56 + rand() * 0.26)
      const bx = x + Math.sin(angle) * rad,
        bz = z + Math.cos(angle) * rad
      if (i % 5 === 0) {
        a.box('#c86a43', bx, 1.85, bz, 2.5, 1.89, 1.96)
        a.box('#3e3736', bx, 1.86, bz + 0.987, 0.8, 1.63, 0.078)
        a.box('#70b9c6', bx, 2.1, bz - 0.987, 1.23, 0.73, 0.095)
        cylinder('#d6432d', bx, 3.183, bz, 0.42, 2.447, 1.27, 4)
      } else palm(bx, 0.88, bz, 0.638 + rand() * 0.85)
      a.rock('#537f31', bx - 0.78, 1.23, bz, 1.83, 0.79, 1.45)
    }
  }
  for (let k = 0; k < 30; k++) {
    const angle = (k * tau) / 30
    const x = 40 + 135 * Math.cos(angle),
      z = -27 + 135 * Math.sin(angle)
    const h = rand() * 22 + 10
    a.rock('#468292', x, 0, z, 22, h, 23, angle)
    if (k % 3 === 0)
      for (let j = 0; j < 6; j++)
        a.rock('#fffcf7', x + j * 5, 24 + 4 * rand(), z, 9, 3.7 + 4 * rand(), 5.85)
  }
  for (let k = 0; k < 5; k++) {
    const x = k % 2 === 0 ? -25 : 112,
      z = -74 + k * 17
    a.rock('#fffef0', x, 0.26, z, 1.05, 0.7, 3.6)
    cylinder('#645257', x, 3.84, z, 0.043, 0.072, 7.44)
    a.cone('#fff7cb', x, 4, z, 2.3, 7, 0, -0.24)
    a.cone('#ed4532', x, 3, z, 1.18, 5, 0, 0.23)
  }
  a.bake(false)
  // Flat fronds need both sides, including those seen below the canopy.
  const baked = scene.children.at(-1) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  baked.material.side = T.DoubleSide
  baked.receiveShadow = true

  const posts = gates.map(([x, z], i) => {
    const [px, pz] = gates[(i + gates.length - 1) % gates.length]
    const [nx, nz] = gates[(i + 1) % gates.length]
    const yaw = Math.atan2(nx - px, nz - pz)
    const pair = new T.Group()
    pair.position.set(x, 0, z)
    pair.rotation.y = yaw
    const sleeves = new T.MeshStandardMaterial()
    const snow = new T.MeshStandardMaterial({ color: 0xfffcdf })
    const navy = new T.MeshStandardMaterial({ color: 0x132844 })
    for (const side of [-1, 1]) {
      const post = new T.Group()
      post.position.x = 4.45 * side
      pair.add(post)
      function piece(y: number, shape: T.BufferGeometry, material: T.Material) {
        const g = new T.Mesh(shape, material)
        g.position.y = y
        post.add(g)
        return g
      }
      piece(0.05, new T.CylinderGeometry(0.57, 0.47, 0.42, 14), navy)
      piece(0.48, new T.CylinderGeometry(0.371, 0.51, 0.72, 14), sleeves)
      piece(0.51, new T.CylinderGeometry(0.425, 0.463, 0.18, 14), snow)
      piece(1.67, new T.CylinderGeometry(0.044, 0.044, 2.16, 7), navy)
      const flag = piece(2.25, new T.BoxGeometry(0.927, 1.06, 0.067), sleeves)
      flag.position.x = 0.446 * side
      flag.rotation.z = -0.08 * side
      const bar = piece(2.06, new T.BoxGeometry(0.929, 0.21, 0.084), snow)
      bar.position.x = 0.431 * side
      bar.rotation.z = -0.08 * side
    }
    scene.add(pair)
    return { pair, sleeves }
  })
  const token = new T.Mesh(new T.OctahedronGeometry(0.46), new T.MeshBasicMaterial({ color: 0xffec52 }))
  scene.add(token)
  function update(time: number, height: number, gate: number) {
    water(time, height)
    light.target.position.copy(ski.state.position)
    light.position.copy(sun).add(light.target.position)
    posts.forEach(({ pair, sleeves }, i) => {
      sleeves.color.set(i === gate ? '#ff4b21' : i < gate ? '#52717e' : '#008a94')
      for (const post of pair.children) {
        const x = pair.position.x + post.position.x * Math.cos(pair.rotation.y)
        const z = pair.position.z - post.position.x * Math.sin(pair.rotation.y)
        post.position.y = ski.surface(x, z)
      }
    })
    token.visible = gate < gates.length
    if (token.visible) {
      token.position.copy(posts[gate].pair.position)
      token.position.y = 2.26 + 0.26 * Math.sin(3.9 * time)
      token.rotation.y = time * 2.1
    }
  }
  return { update }
}
