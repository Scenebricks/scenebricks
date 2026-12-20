import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'

/** All distant elements are procedural. Keep the ecliptic fixed in world space
 * so that the curvature of the running surface remains visible during turns. */
export function orbit(scene: T.Scene) {
  const rand = seeded(132)
  const sky = new T.Mesh(
    new T.SphereGeometry(198, 32, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
   varying vec3 dir;
   void main(){
     dir=position;
     gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
   }`,
      fragmentShader: `
   varying vec3 dir;
   void main(){
     vec3 d=normalize(dir);
     float h=dot(d,normalize(vec3(-.3,1.,.04)));
     float glow=exp(-abs(h+.23)*3.);
     float warm=max(0.,dot(d,normalize(vec3(-.55,.27,-.8))));
     vec3 c=mix(vec3(.003,.005,.027),vec3(.018,.061,.177),glow);
     c+=vec3(.14,.035,.096)*glow*pow(warm,2.);
     c+=vec3(.015,.091,.15)*pow(max(0.,-d.y),4.);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`,
    }),
  )
  scene.add(sky)
  const stars: number[] = []
  for (let n = 0; n < 2400; n++) {
    const a = rand() * Math.PI * 2,
      y = rand() * 2 - 1,
      r = Math.sqrt(1 - y * y)
    stars.push(146 * r * Math.cos(a), 146 * y, 146 * r * Math.sin(a))
  }
  const points = new T.BufferGeometry()
  points.setAttribute('position', new T.Float32BufferAttribute(stars, 3))
  scene.add(
    new T.Points(
      points,
      new T.PointsMaterial({
        color: '#d5eaff',
        size: 0.39,
        depthWrite: false,
        transparent: true,
        opacity: 0.82,
      }),
    ),
  )
  const planet = new T.Group()
  planet.position.set(-47, 7, -73)
  planet.rotation.set(-0.54, -0.14, 0.28, 'ZYX')
  const gas = new T.Mesh(
    new T.SphereGeometry(16, 80, 48),
    new T.ShaderMaterial({
      vertexShader: `
     varying vec3 n;
     varying vec3 eye;
     void main(){
       n=normal;
       eye=(modelViewMatrix*vec4(position,1.)).xyz;
       gl_Position=projectionMatrix*vec4(eye,1.);
     }`,
      fragmentShader: `
     varying vec3 n;
     varying vec3 eye;
     uniform mat3 normalMatrix;
     void main(){
       vec3 dir=normalize(n);
       float f=dir.y+.027*sin(6.*dir.x+2.*dir.y)+.006*sin(30.*dir.x+10.*dir.y);
       float bands=.53+.34*sin(13.*f)+.11*sin(47.*f)+.046*sin(136.*f);
       vec3 tint=mix(vec3(.76,.095,.115),vec3(1.28,.65,.275),bands);
       float light=smoothstep(-.12,.63,dot(dir,normalize(vec3(-1.,.46,.1))));
       vec3 c=tint*(.07+.93*light)+vec3(.033,.019,.072)*(1.-light);
       float rim=pow(1.-abs(dot(normalize(normalMatrix*dir),normalize(eye))),2.);
       gl_FragColor=vec4(c+rim*vec3(.87,.36,.17),1.);
       #include <colorspace_fragment>
     }`,
    }),
  )
  planet.add(gas)
  for (const [a, b, opacity] of [
    [20, 21, 0.28],
    [21.2, 23.6, 0.68],
    [23.78, 24.1, 0.74],
    [24.4, 26.3, 0.38],
    [26.7, 27, 0.18],
  ]) {
    const ring = new T.Mesh(
      new T.RingGeometry(a, b, 144),
      new T.MeshBasicMaterial({
        color: '#ffdba5',
        transparent: true,
        opacity,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    ring.rotation.x = Math.PI / 2
    planet.add(ring)
  }
  scene.add(planet)
  const moon = new T.Mesh(
    new T.IcosahedronGeometry(12, 3),
    new T.MeshStandardMaterial({ color: '#85adce', flatShading: true }),
  )
  moon.position.set(-44, -19, 41)
  scene.add(moon)
  const rocks = scenery(scene)
  for (let i = 0; i < 270; i++) {
    const a = rand() * Math.PI * 2,
      r = 43 + rand() * 24
    const w = 0.06 + rand() ** 5 * 2.2
    rocks.rock(
      rand() > 0.5 ? '#715979' : '#53637e',
      11 + r * Math.cos(a),
      -8 - rand() * 20,
      r * Math.sin(a),
      w,
      w * 0.78,
      w * 1.2,
      a,
      a * 2,
    )
  }
  rocks.bake(false)
  const main = new T.DirectionalLight('#fff5db', 2.65)
  main.position.set(-4, 8, 5)
  const rim = new T.DirectionalLight('#58d7ff', 1.75)
  rim.position.set(7, -4, -6)
  scene.add(main, rim, new T.HemisphereLight('#d3ddff', '#a3d5ff', 1.52))
  return (seconds: number) => {
    gas.rotation.y = seconds * 0.017
  }
}
