import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { plumeNoise, plumeStream } from "../../../gallery/rendering/plume-stream";
import type { ExhaustFrame } from "../effects";
import type { Vec3 } from "../physics";
import { driveSocket, failingDrive, outletLimit } from "./policy";
import { claimVapor, vaporVelocity } from "./vapor";

const slots=32;
// Billboard world centres and directions are expressed in the same rebased
// metre space as the fighter. No dynamic lights, texture generation per puff,
// or scenes observing the flight state. All active effects are one draw.
const vertex = `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view;
uniform mat4 projection;
uniform vec4 field[32];
uniform vec4 flow[32];
uniform vec4 life[32];
varying vec2 tile;
varying vec4 parms;
varying float spark;
void main(){
 int i=int(uv.x+0.5);
 vec4 f=field[i], l=life[i], d=flow[i];
 tile=position.xy;
 parms=l;
 spark=position.z;
 if(l.x<0. || (spark>0.5 && (l.w<0. || l.w>1.))){
   gl_Position=vec4(2.,2.,2.,1.);return;
 }
 vec3 at=(view*vec4(f.xyz,1.)).xyz;
 if(spark<0.5){
   float a=l.x, angle=6.2831*d.w+1.34*a;
   vec2 shape=vec2(cos(angle)*tile.x-sin(angle)*tile.y,sin(angle)*tile.x+cos(angle)*tile.y);
   vec2 projected=(view*vec4(d.xyz,0.)).xy;
   float spread=length(projected);
   if(spread>0.15){
     vec2 axis=projected/spread;
     shape+=axis*dot(axis,shape)*spread*(0.48+0.30*a);
   }
   float scale=f.w*(1.04+2.34*a+0.33*a*a);
   gl_Position=projection*vec4(at+vec3(shape*scale,0.),1.);
 }else{
   vec3 outflow=(view*vec4(d.xyz,0.)).xyz;
   vec2 axis=outflow.xy;
   axis=length(axis)>1e-4?normalize(axis):vec2(0.8,0.6);
   vec2 ortho=vec2(-axis.y,axis.x);
   vec3 vent=at+outflow*f.w*(0.09+0.67*l.w);
   gl_Position=projection*vec4(vent+vec3(axis*tile.x*f.w*(0.54+0.55*l.w)+ortho*tile.y*f.w*0.11,0.),1.);
 }
}
`;
const fragment = `
precision highp float;
uniform sampler2D curls;
varying vec2 tile;
varying vec4 parms;
varying float spark;
void main(){
 float age=parms.x, seed=parms.y, density=parms.z;
 if(age<0.)discard;
 if(spark>0.5){
   float tail=(1.-parms.w)*(1.-smoothstep(0.16,1.,abs(tile.y)))*(1.-smoothstep(0.2,1.,abs(tile.x)));
   float alpha=0.76*tail;
   if(alpha<0.012)discard;
   vec3 hot=mix(vec3(1.,0.55,0.23),vec3(1.,0.91,0.71),smoothstep(0.05,0.84,tile.x));
   gl_FragColor=vec4(hot*alpha,alpha);return;
 }
 vec2 st=tile*.265+vec2(seed*3.1,seed*7.07);
 vec2 time=vec2(age*0.12,-age*0.08);
 vec2 curl=texture2D(curls,st*.48-time).rg-vec2(0.5);
 float field=texture2D(curls,st+curl*0.24+time).b*.66+
             texture2D(curls,st*1.92-curl*0.12+time*.8).a*.34;
 float rim=1.-smoothstep(0.23,0.98,min(1.,length(tile+curl*.31)));
 float breakup=smoothstep(0.20,0.72,field+rim*0.11);
 float opticalDepth=1.38*rim*breakup*density*smoothstep(0.,0.032,age)*pow(1.-age,1.89);
 float alpha=1.-exp(-opticalDepth);
 if(alpha<0.008)discard;
 // Gray vapor, not an additive flame: depth occlusion still hides the
 // far-side nozzle and stars soften through the overlapping plumes.
 float edge=clamp(field*0.91+(1.-rim)*0.20,0.,1.);
 vec3 ash=mix(vec3(.22,.225,.238),vec3(.63,.635,.622),edge);
 gl_FragColor=vec4(ash*alpha,alpha);
}
`;
type Puff={x:number;y:number;z:number;vx:number;vy:number;vz:number;dx:number;dy:number;dz:number;
  age:number;span:number;fade:number;size:number;seed:number;hot:boolean;density:number;id:string};
type Drive={next:number;turn:number;sequence:number};

export function fighterDriveSmoke(scene: Scene) {
  const puff = plumeStream(scene,0,slots,[1,1],"Fighter engine vapor and cinders");
  const mat = new ShaderMaterial("Fighter engine vapor",scene,
    {vertexSource:vertex,fragmentSource:fragment},
    {attributes:["position","uv"],uniforms:["view","projection","field","flow","life"],samplers:["curls"],needAlphaBlending:true});
  mat.backFaceCulling=false;
  mat.disableDepthWrite=true;
  mat.alphaMode=Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  mat.setTexture("curls",plumeNoise(scene));
  puff.material=mat;
  const uniforms = [new Array<number>(slots*4).fill(0),new Array<number>(slots*4).fill(0),new Array<number>(slots*4).fill(-1)] as const;
  const [field,flow,life]=uniforms;
  mat.setArray4("field",field);mat.setArray4("flow",flow);mat.setArray4("life",life);
  const stock = Array.from({length:slots},():Puff=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1,
    age:-1, span:1, fade:1,size:1,seed:0,hot:false,density:0,id:""}));
  const drives=new Map<string,Drive>(), active=new Set<string>();
  let clock=0,cursor=0,live=0,glints=0,visible=0,disposed=false;
  function append(f:ExhaustFrame,state:Drive,i:number) {
    const socket = f.outlets[i];
    if(!socket) return;
    const {origin,direction}=driveSocket(f.pose,socket,f.centre);
    // Avalanche neighbouring pulse numbers before converting to noise.
    // Successive puffs should not paint the same silhouette down the wake.
    let key=state.sequence++*1664525+1013904223+Math.imul(i+1,0x85ebca6b);
    key=Math.imul(key^(key>>>15),0x2c1b3c6d);
    key=Math.imul(key^(key>>>12),0x297a2d39);
    const rng=((key^(key>>>15))>>>0)/4294967296;
    const broken = 1-Math.max(0,f.pose.integrity/failingDrive);
    // Lasting world-frame wake: only new puffs see this frame's muzzle.
    // Older puffs keep their own direction, velocity, age and optical size.
    const velocity=vaporVelocity(f.pose,origin,direction,socket.radius,rng);
    const slot=claimVapor(stock,f.pose.id);
    if(!slot)return;
    slot.id=f.pose.id;slot.x=origin.x;slot.y=origin.y;slot.z=origin.z;
    slot.dx=direction.x;slot.dy=direction.y;slot.dz=direction.z;
    slot.vx=velocity.x;slot.vy=velocity.y;slot.vz=velocity.z;
    slot.age=0;slot.span=2.65+0.57*rng;slot.fade=1;slot.seed=rng;
    slot.size=Math.min(2.8,socket.radius*(1.64+0.32*broken));
    slot.hot=state.sequence%7 === (i+2)%7; // Visible moment, not a flame.
    slot.density=0.75+0.21*broken;
  }
  function reset(){
    for(const p of stock)p.age=-1;
    active.clear();drives.clear();live=glints=visible=clock=cursor=0;
    life.fill(-1);puff.setEnabled(false);
  }
  return {
    get active(){return live;}, get sparks(){return glints;},
    get visible(){return visible;}, get emitters(){return active.size;},
    frame(frames:readonly ExhaustFrame[],camera:TargetCamera,origin:Vec3,dt:number){
      if(disposed)return;
      const step=Number.isFinite(dt)&&dt>0?Math.min(0.16,dt):0;
      active.clear();
      for(const f of frames) if(f.failed&&!f.pose.disabled) active.add(f.pose.id);
      for(const id of drives.keys()) if(!active.has(id)) drives.delete(id);
      // Mounts already represent the end of this step. Advance only existing
      // vapor before sampling the current sockets; otherwise the first puff
      // inherits a whole extra frame of motion, often inside a moving hull.
      for(const p of stock){
        if(p.age<0)continue;
        p.age+=step;
        if(!active.has(p.id))p.fade=Math.max(0,p.fade-step/0.95);
        if(p.age>=p.span||p.fade<=0)p.age=-1;
      }
      clock+=step;
      if(active.size&&step){
        let admitted=0;
        for(let k=0;k<frames.length&&admitted<2;k++){
          const j=(cursor+k)%frames.length, f=frames[j];
          if(!f?.failed||f.pose.disabled)continue;
          const d=drives.get(f.pose.id)??{next:0,turn:0,sequence:0};
          if(d.next>clock)continue;
          let selected=-1, count=0;
          for(let i=0;i<Math.min(outletLimit,f.outlets.length);i++)
            if(f.failed & (1<<i)){
              if(selected<0 || d.turn===count)selected=i;
              count++;
            }
          if(selected<0||!count)continue;
          append(f,d,selected);
          d.turn=(d.turn+1)%count;
          const old=f.pose.integrity/failingDrive;
          d.next=clock+0.104+0.059*old;
          drives.set(f.pose.id,d);
          admitted++;
        }
        if(frames.length) cursor=(cursor+Math.max(1,Math.ceil(frames.length*0.173)))%frames.length;
      }
      live=glints=visible=0;
      for(let i=0;i<stock.length;i++){
        const p=stock[i];if(!p)continue;
        const n=i*4;life[n]=-1;life[n+3]=-1;
        if(p.age<0)continue;
        live++;
        const x=p.x-origin.x+p.vx*p.age,y=p.y-origin.y+p.vy*p.age,z=p.z-origin.z+p.vz*p.age;
        const limit=Math.min(camera.maxZ,3400);
        if(Math.max(Math.abs(x-camera.position.x),Math.abs(y-camera.position.y),Math.abs(z-camera.position.z))>limit)continue;
        visible++;
        field[n]=x;field[n+1]=y;field[n+2]=z;field[n+3]=p.size;
        flow[n]=p.dx;flow[n+1]=p.dy;flow[n+2]=p.dz;flow[n+3]=p.seed;
        life[n]=Math.max(0.025,p.age/p.span);life[n+1]=p.seed;life[n+2]=p.fade*p.density;
        if(p.hot&&p.age<=0.31&&active.has(p.id)){life[n+3]=p.age/0.31;glints++;}
      }
      puff.setEnabled(visible>0);
    },
    reset,
    dispose(){if(disposed)return;reset();disposed=true;puff.dispose(false,true);},
  };
}
