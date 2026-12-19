import * as T from 'three'
import {createInput,createCamera,type Action,type Extension} from '../../packages/core'
import {createController} from '../../modules/movement/third-person'
import {course,landscape} from './course'
import {explorer,disposeScene,fit} from './art'
import type {Mount,Configuration} from './types'

import {touch} from './touch'

export const mountMovement:Mount=async({canvas,overlay,config,capture,frame})=>{
 const query=new URLSearchParams(location.search)
 const id=query.get('module')??'third-person'
 const level=course(id)
 function extensions(_config:Configuration):Extension[]{
 return []
 }
 const actor=await createController(level,config['third-person'],extensions(config))
 const {state}=actor
 const input=createInput(canvas)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:capture})
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.06,260)
 const follow=createCamera(camera,4.1,1.27)
 const resize=fit(canvas,renderer,camera,capture)
 const water=landscape(scene,level,id,capture)
 const suit=explorer();scene.add(suit.root)
 const debug=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:'#88ff33',depthTest:false}))
 debug.frustumCulled=false;debug.renderOrder=99;debug.visible=false;scene.add(debug)
 const rope=new T.Mesh(new T.CylinderGeometry(.036,.036,1,8),new T.MeshBasicMaterial({color:'#ff7d11'}))
 scene.add(rope)
 const up=new T.Vector3(0,1,0)
 if(!capture)touch(overlay,input,config)
 actor.animate((s,dt)=>suit.pose(s.mode,Math.hypot(s.velocity.x,s.velocity.z),s.time,dt))
 let last=performance.now(),raf=0
 function reset(){actor.reset();input.clear();input.yaw=0;input.pitch=.26;follow.reset()}
 function render(now:number){
 const dt=Math.min(.1,(now-last)/1000);last=now
 if(!capture){
 actor.advance(Math.max(0,dt),input.sample(dt))
 if(state.position.y< -7)reset()
 }
 const {position:p,anchor}=state
 suit.root.position.copy(p);suit.root.rotation.y=state.facing
 water(state.time)
 rope.visible=!!anchor
 if(anchor){
 const start=suit.root.position.clone().addScaledVector(up,1.65),dir=new T.Vector3().copy(anchor).sub(start)
 rope.scale.y=dir.length();rope.position.copy(start).addScaledVector(dir,.5)
 rope.quaternion.setFromUnitVectors(up,dir.normalize())
 }
 if(debug.visible){
 debug.geometry.dispose()
 debug.geometry=new T.BufferGeometry()
 debug.geometry.setAttribute('position',new T.BufferAttribute(actor.debug().vertices,3))
 }
 if(!capture)follow.update(dt,state,input.yaw,input.pitch,level)
 renderer.render(scene,camera);frame()
 if(!capture)raf=requestAnimationFrame(render)
 }
 if(capture){
 const hero=query.has('hero')
 if(hero)actor.reset({x:0,y:3.22,z:-4.3})
 for(let i=0;i<26;i++)actor.advance(1/60,{z:-1,sprint:true})
 const p=state.position
 camera.fov=hero?44:48;camera.updateProjectionMatrix()
 camera.position.set(p.x+(hero?1.67:-2),p.y+(hero?1.46:1.39),p.z+(hero?3.1:2.54))
 camera.lookAt(p.x+(hero?-.42:.32),p.y+.93,p.z-.34)
 } 
 raf=requestAnimationFrame(render)
 return {
 configure(c){actor.configure(c['third-person']);actor.use(extensions(c));touch(overlay,input,c)},
 debug(show){debug.visible=show},
 stats(){const p=state.position;return {mode:state.mode,x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2),speed:+Math.hypot(state.velocity.x,state.velocity.z).toFixed(1),draws:renderer.info.render.calls}},
 reset,dispose(){cancelAnimationFrame(raf);resize();input.dispose();actor.dispose();overlay.replaceChildren();disposeScene(scene);renderer.dispose()}
 }
}
