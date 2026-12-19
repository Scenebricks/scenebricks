import {
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  WebGLRenderTarget,
  PerspectiveCamera,
  Plane,
  Vector3,
  type Scene,
  type WebGLRenderer,
} from 'three'
const defaults = {
  shallow: '#128d91',
  deep: '#062640',
  height: 0.22,
  speed: 0.8,
  frequency: 0.85,
  roughness: 0.24,
  depth: 6,
  reflection: true,
  refraction: true,
}
const ranges: Record<string, number[]> = {
  height: [0, 0.65],
  speed: [0, 3],
  frequency: [0.2, 3],
  roughness: [0.01, 1],
  depth: [0, 20],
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

const waves = `
uniform float height,frequency,clock;
float swell(vec2 p){
 p*=frequency;
 return height*(.56*sin(dot(p,vec2(.73,.57))+clock)+.25*sin(dot(p,vec2(.61,-1.31))-clock*1.39)
 +.14*sin(dot(p,vec2(2.7,.86))+clock*1.94)+.05*sin(dot(p,vec2(2.,4.))+clock*2.83));
}`
export function createRealisticWater(options: Partial<Settings> = {}) {
  let settings = { ...defaults, ...options }
  validate(settings)
  const mirror = new WebGLRenderTarget(512, 512),
    below = mirror.clone()
  const reflected = new PerspectiveCamera()
  const uniforms = {
    clock: { value: 0 },
    frequency: { value: 1 },
    height: { value: 0 },
    roughness: { value: 0 },
    depth: { value: 0 },
    deep: { value: new Color() },
    shallow: { value: new Color() },
    reflection: { value: false },
    refraction: { value: false },
    mirror: { value: mirror.texture },
    below: { value: below.texture },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader:
      waves +
      `
 varying vec3 point; varying vec4 projected;
 void main(){
 point=(modelMatrix*vec4(position,1.)).xyz;
 point.y+=swell(point.xz);
 projected=projectionMatrix*viewMatrix*vec4(point,1.);
 gl_Position=projected;
 }`,
    fragmentShader:
      waves +
      `
 uniform vec3 deep,shallow;
 uniform float depth,roughness;
 uniform bool reflection,refraction;
 uniform sampler2D mirror,below;
 varying vec3 point;varying vec4 projected;
 float surface(vec2 p){
 float y=swell(p);
 vec2 q=p*frequency;
 float amp=.026*height;
 for(int i=0;i<4;i++){
 q=mat2(1.36,-1.08,1.08,1.36)*q;
 y+=amp*sin(5.6*q.x+1.6*cos(3.1*q.y+clock)+clock*float(i+2));
 amp*=.55;
 }
 return y;
 }
 void main(){
 vec3 eye=normalize(cameraPosition-point);
 vec2 p=point.xz;
 float stepSize=clamp(distance(cameraPosition,point)*.002,.009,.12);
 vec2 d=vec2(stepSize,0.);
 vec3 n=normalize(vec3(surface(p-d.xy)-surface(p+d.xy),stepSize*2.,surface(p-d.yx)-surface(p+d.yx)));
 vec3 r=reflect(-eye,n);
 float f=.025+.975*pow(1.-clamp(dot(n,eye),0.,1.),5.);
 vec2 uv=projected.xy/projected.w*.5+.5;
 vec2 offset=n.xz*(.063+.05*roughness);
 vec3 sky=mix(vec3(1.,.57,.34),vec3(.08,.28,.59),smoothstep(-.1,.56,r.y));
 if(reflection)sky=mix(sky,texture2D(mirror,clamp(vec2(1.-uv.x,uv.y)+offset,.002,.998)).rgb,.92-.35*roughness);
 vec3 base=mix(shallow,deep,1.-exp(-.21*depth/max(.45,eye.y)));
 if(refraction)base=mix(base,texture2D(below,clamp(uv-offset,.002,.998)).rgb,.63*exp(-.23*depth));
 vec3 c=mix(base,sky,clamp(.21+f*.94,0.,1.));
 float light=max(dot(r,normalize(vec3(-.28,.21,-1.))),0.);
 c+=vec3(1.,.65,.27)*((1.-roughness*.87)*6.*pow(light,mix(850.,44.,roughness))+.26*pow(light,11.));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const mesh = new Mesh(new PlaneGeometry(128, 128, 242, 242).rotateX(-Math.PI / 2), material)
  let previous = 0,
    disposed = false
  const active = () => {
    if (disposed) throw Error('Water disposed')
  }
  function configure(patch: Partial<Settings>) {
    active()
    const next = { ...settings, ...patch }
    validate(next)
    settings = next
    for (const k of ['depth', 'roughness', 'height', 'frequency'] as const) uniforms[k].value = next[k]
    uniforms.deep.value.set(next.deep)
    uniforms.shallow.value.set(next.shallow)
    uniforms.reflection.value &&= next.reflection
    uniforms.refraction.value &&= next.refraction
  }
  configure(options)
  const eye = new Vector3(),
    target = new Vector3()
  // Reflect both camera position and orientation about world y=0. Restore host state even on errors.
  function capture(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    active()
    const saved = renderer.getRenderTarget(),
      shown = mesh.visible,
      planes = renderer.clippingPlanes
    mesh.visible = false
    try {
      if (settings.reflection) {
        reflected.copy(camera, false)
        camera.getWorldPosition(eye)
        camera.getWorldDirection(target)
        reflected.position.copy(eye)
        reflected.position.y *= -1
        reflected.up.y *= -1
        target.y *= -1
        reflected.lookAt(target.add(reflected.position))
        renderer.clippingPlanes = [new Plane(new Vector3(0, 1, 0), 0.06)]
        renderer.setRenderTarget(mirror)
        renderer.render(scene, reflected)
        uniforms.reflection.value = true
      }
      if (settings.refraction) {
        renderer.clippingPlanes = [new Plane(new Vector3(0, -1, 0), 0.09)]
        renderer.setRenderTarget(below)
        renderer.render(scene, camera)
        uniforms.refraction.value = true
      }
    } finally {
      renderer.clippingPlanes = planes
      renderer.setRenderTarget(saved)
      mesh.visible = shown
    }
  }
  return {
    mesh,
    configure,
    capture,
    get settings() {
      return { ...settings }
    },
    update(seconds: number) {
      active()
      if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
      uniforms.clock.value =
        seconds === 0 ? 0 : uniforms.clock.value + (seconds - previous) * settings.speed
      previous = seconds
    },
    dispose() {
      if (disposed) return
      disposed = true
      mesh.removeFromParent()
      mesh.geometry.dispose()
      material.dispose()
      mirror.dispose()
      below.dispose()
    },
  }
}
