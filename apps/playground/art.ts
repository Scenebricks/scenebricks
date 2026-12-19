import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function disposeScene(scene:T.Object3D){
 scene.traverse(o=>{
 if(o instanceof T.DirectionalLight) o.shadow.dispose()
 if(o instanceof T.InstancedMesh)o.dispose()
 if(o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points){
 o.geometry.dispose()
 for(const mat of Array.isArray(o.material)?o.material:[o.material]){
 mat.map?.dispose()
 mat.dispose()
 }
 }
 })
}
export function fit(canvas:HTMLCanvasElement, renderer:T.WebGLRenderer, camera:T.PerspectiveCamera,capture=false){
 const resize=()=>{
 const w=Math.max(canvas.clientWidth,1), h=Math.max(canvas.clientHeight,1)
 renderer.setPixelRatio(capture?1:Math.min(devicePixelRatio,1.6))
 renderer.setSize(w,h,false)
 camera.aspect=w/h;camera.updateProjectionMatrix()
 }
 const observer=new ResizeObserver(resize)
 resize();observer.observe(canvas)
 return ()=>observer.disconnect()
}
export function seeded(seed=43){
 return ()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
}
/** Bake the static world to vertex colours and a handful of draws. */
export function scenery(scene:T.Scene){
 const shapes:T.BufferGeometry[]=[]
 const matrix=new T.Matrix4(), euler=new T.Euler(), q=new T.Quaternion(),pos=new T.Vector3(),scale=new T.Vector3()
 const add=(geo:T.BufferGeometry,color:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0)=>{
 const g=geo.index?geo.toNonIndexed():geo
 g.deleteAttribute('uv')
 matrix.compose(pos.set(x,y,z),q.setFromEuler(euler.set(rx,ry,rz)),scale.set(w,h,d))
 g.applyMatrix4(matrix)
 const tint=new T.Color(color)
 const count=g.getAttribute('position').count
 const c=new Float32Array(count*3)
 for(let i=0;i<count;i++)tint.toArray(c,3*i)
 g.setAttribute('color',new T.BufferAttribute(c,3))
 shapes.push(g)
 }
 function bake(shadows=true){
 if(!shapes.length)return
 const geometry=mergeGeometries(shapes)
 const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.92}))
 mesh.castShadow=mesh.receiveShadow=shadows
 scene.add(mesh)
 for(const g of shapes)g.dispose()
 shapes.length=0
 }
 const box=(c:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0)=>add(new T.BoxGeometry(),c,x,y,z,w,h,d,rx,ry,rz)
 const rock=(c:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0)=>add(new T.DodecahedronGeometry(1),c,x,y,z,w,h,d,0,ry,rz)
 const cone=(c:string,x:number,y:number,z:number,w:number,h:number,ry=0,rz=0)=>add(new T.ConeGeometry(1,1,7),c,x,y,z,w,h,w,0,ry,rz)
 return {bake,box,rock,cone,add}
}
export function sky(scene:T.Scene, high:string, low:string, sun:T.Vector3){
 const sphere=new T.Mesh(new T.SphereGeometry(210,32,24),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{high:{value:new T.Color(high)},low:{value:new T.Color(low)},sun:{value:sun.clone().normalize()}},
 vertexShader:`varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`varying vec3 dir;uniform vec3 high,low,sun;
 void main(){
 vec3 d=normalize(dir);
 float light=max(dot(d,sun),0.);
 vec3 c=mix(low,high,smoothstep(-.06,.69,d.y));
 c+=vec3(1.,.74,.46)*(.46*pow(light,8.)+.8*pow(light,90.)+4.*smoothstep(.9987,.999,light));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`
 }))
 scene.add(sphere)
}
/** Rigid articulated field suit with a tinted visor, segmented boots and rescue pack. */
export function explorer(){
 const root=new T.Group()
 const pivot=(p:T.Object3D,x:number,y:number,z:number)=>{
 const g=new T.Group(); p.add(g); g.position.set(x,y,z); return g
 }
 const shell='#fffaf0', rubber='#17213a',orange='#ff5915',steel='#475367',light='#46fff9'
 function part(p:T.Object3D,c:string,x:number,y:number,z:number,w:number,h:number,d:number,r=.045){
 const m=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,r),new T.MeshStandardMaterial({color:c,roughness:c===rubber?.26:.64,metalness:c===rubber?.28:.03,emissive:c===light?light:0,emissiveIntensity:.65}))
 m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;p.add(m);return m
 }
 const hips=pivot(root,0,.81,0),body=pivot(hips,0,.05,0)
 part(hips,rubber,0,.01,0,.415,.205,.316)
 part(body,steel,0,.12,0,.372,.31,.277)
 part(body,shell,0,.29,-.012,.48,.31,.325,.09)
 part(body,orange,0,.36,-.018,.485,.07,.328)
 part(body,rubber,0,.456,0,.295,.095,.294)
 const helmet=pivot(body,0,.64,-.016)
 part(helmet,shell,0,.012,0,.469,.444,.452,.15)
 part(helmet,'#09243a',0,-.008,-.081,.48,.283,.381,.112)
 part(helmet,'#275772',0,.05,-.25,.329,.087,.047)
 part(helmet,orange,0,.111,.034,.077,.231,.402,.035)
 part(helmet,rubber,0,-.055,.216,.228,.072,.032)
 part(helmet,light,0,-.055,.238,.152,.025,.013)
 part(body,rubber,0,.235,.195,.378,.458,.182)
 part(body,orange,0,.251,.263,.347,.398,.137)
 part(body,'#fb962a',0,.354,.324,.336,.118,.037)
 part(body,rubber,0,.195,.334,.222,.155,.033)
 part(body,light,0,.213,.356,.131,.034,.011)
 part(body,steel,-.16,.5,.259,.023,.266,.024)
 const limbs=[-1,1].map(s=>{
 part(helmet,steel,s*.238,-.019,-.002,.054,.162,.161)
 part(helmet,orange,s*.26,-.019,-.002,.054,.115,.116)
 part(body,rubber,s*.158,.304,-.163,.06,.278,.057)
 const thigh=pivot(hips,s*.126,0,0), shin=pivot(thigh,0,-.376,0)
 part(thigh,steel,0,-.194,0,.197,.384,.232,.082)
 part(thigh,shell,0,-.19,.014,.219,.234,.239)
 part(shin,rubber,0,-.1,0,.176,.32,.172)
 part(shin,shell,0,-.214,0,.193,.221,.199)
 part(shin,orange,0,-.273,0,.198,.051,.203)
 part(shin,rubber,0,-.36,-.04,.215,.147,.319)
 const arm=pivot(body,s*.294,.36,0), elbow=pivot(arm,0,-.29,0)
 part(arm,rubber,0,-.146,0,.139,.341,.165)
 part(arm,orange,0,-.039,0,.186,.199,.221,.07)
 part(elbow,shell,0,-.102,0,.155,.223,.172)
 part(elbow,steel,0,-.175,0,.161,.055,.179)
 part(elbow,rubber,0,-.259,-.012,.141,.157,.173)
 return {s,thigh,shin,arm,elbow}
 })
 let phase=0
 function pose(mode:string,speed:number,time:number,dt:number){
 const swim=mode==='swim'||mode==='dive', climb=mode==='climb'||mode==='ledge', swing=mode==='swing', air=mode==='jump'||mode==='fall'
 const stride=climb?.72:Math.min(1,speed/5)
 phase+=dt*(climb?6:swim?4:Math.max(4,speed*1.91))
 hips.position.y=swim?1.015+.022*Math.sin(phase*2):.803+Math.sin(time*3)*.009+Math.abs(Math.cos(phase))*stride*.055
 hips.rotation.x=swim?-1.16:swing?.32:climb?-.06:-stride*.18
 body.rotation.y=Math.cos(phase)*stride*.137
 helmet.rotation.x=swim?1.19:.09
 for(const {s,thigh,shin,arm,elbow} of limbs){
 const a=Math.cos(phase)*s*stride
 if(swim){
   const stroke=phase+(s>0?Math.PI:0)
   thigh.rotation.x=a*.21
   shin.rotation.x=-.16-.16*Math.sin(stroke)
   arm.rotation.x=2.70-stroke
   arm.rotation.z=s*.43
   elbow.rotation.x=.46-.36*Math.cos(stroke)
   continue
 }
 thigh.rotation.x=air?s*.72+.43:swing?s*.34+.43:a*.87+stride*.28
 shin.rotation.x=air?-1.27:swing?-.86:-.08-stride*.32-Math.max(0,Math.sin(phase)*s)*stride*.88
 arm.rotation.x=swing?2.66:climb?2.12+a:air?.33+s*1.08:-a*1.04-.16
 arm.rotation.z=s*(air?.94:swing?.18:.13)
 elbow.rotation.x=swing?.26:climb?.7:.24+stride*.9
 }
 }
 return {root,pose}
}
