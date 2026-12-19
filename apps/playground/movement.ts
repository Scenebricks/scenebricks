import * as T from 'three'
import {createInput,createCamera,type Extension} from '../../packages/core'
import {createController} from '../../modules/movement/third-person'
import {createDoubleJump} from '../../modules/movement/double-jump'
import {createWallClimb} from '../../modules/traversal/wall-climb'
import {createRopeSwing} from '../../modules/traversal/rope-swing'
import {createSwimming} from '../../modules/movement/swimming'
import {course,landscape} from './course'
import {explorer,disposeScene,fit} from './art'
import type {Mount,Configuration} from './types'

import {touch} from './touch'

export const mountMovement:Mount=async({canvas,overlay,config,capture,frame})=>{
 const query=new URLSearchParams(location.search)
 const id=query.get('module')??'third-person'
 const level=course(id)
 function extensions(c:Configuration):Extension[]{
 const out:Extension[]=[]
 if(c['double-jump'])out.push(createDoubleJump(c['double-jump']))
 if(c['wall-climb'])out.push(createWallClimb(c['wall-climb']))
 if(c['rope-swing'])out.push(createRopeSwing(c['rope-swing']))
 if(c.swimming)out.push(createSwimming(c.swimming))
 return out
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
 const pulseMesh=new T.Mesh(new T.TorusGeometry(1,.026,6,48),new T.MeshBasicMaterial({color:'#bcffff',transparent:true}))
 pulseMesh.rotation.x=Math.PI/2;scene.add(pulseMesh)
 let pulse=-10
 actor.on(event=>{
 if(event.type==='jump'||event.type==='water-enter'||event.type==='land'){
 pulse=state.time
 pulseMesh.position.copy(state.position).y=event.type==='water-enter'?-.10:state.position.y+.06
 }
 if(event.type==='reset')pulse=-10
 })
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
 const elapsed=state.time-pulse
 pulseMesh.visible=elapsed<.46
 pulseMesh.scale.setScalar(.3+elapsed*2.3);pulseMesh.material.opacity=1-elapsed/.46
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
 const frames:Record<string,number>={'wall-climb':73,'rope-swing':66,swimming:56,'double-jump':44}
 for(let i=0;i<(frames[id]??26);i++)actor.advance(1/60,{z:-1,sprint:id==='third-person',climb:id==='wall-climb',grapple:id==='rope-swing',jump:id==='double-jump'&&(i===10||i===30)})
 const p=state.position
 camera.fov=hero?44:48;camera.updateProjectionMatrix()
 const shots:Record<string,number[]>={
 hero:[1.67,1.46,3.1,-.42,.93,-.34],
 'wall-climb':[-2.19,1.64,2.46,.28,.93,-.16],
 'double-jump':[3.02,.42,1.92,-.26,.74,-.35],
 'rope-swing':[-3.87,.18,2.29,.21,1.51,-.48],
 swimming:[1.51,2.49,-1.85,-.14,1.29,.1]
 }
 const [x,y,z,tx,ty,tz]=shots[hero?'hero':id]??[-2,1.39,2.54,.32,.93,-.34]
 camera.position.set(p.x+x,p.y+y,p.z+z)
 camera.lookAt(p.x+tx,p.y+ty,p.z+tz)
  } 
 raf=requestAnimationFrame(render)
 return {
 configure(c){actor.configure(c['third-person']);actor.use(extensions(c));touch(overlay,input,c)},
 debug(show){debug.visible=show},
 stats(){const p=state.position;return {mode:state.mode,x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2),speed:+Math.hypot(state.velocity.x,state.velocity.z).toFixed(1),draws:renderer.info.render.calls}},
 reset,dispose(){cancelAnimationFrame(raf);resize();input.dispose();actor.dispose();overlay.replaceChildren();disposeScene(scene);renderer.dispose()}
 }
}
