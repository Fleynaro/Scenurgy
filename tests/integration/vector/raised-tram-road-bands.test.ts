import assert from "node:assert/strict";
import { it } from "vitest";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { openVectorGeneration, owner, pageBounds, type Instance, type PageResult, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { tramFrame } from "../../../asset-packs/generation/urban/transit";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { checkRoadJoin, type RoadNetwork, projectInterchange } from "@scenurgy/routes-pack/roadway";
import type { RoutePort } from "@scenurgy/routes-pack/core";
type P=Readonly<{x:number;y:number;z:number}>;
type X=Readonly<{x:number;z:number}>;
type Box=Readonly<{xmin:number;xmax:number;zmin:number;zmax:number}>;
type Tri=Readonly<{part:string;poly:readonly X[];box:Box}>;
type Course=NonNullable<RoadPiece["route"]["tram"]>[number];
type Shape=Pick<Course,"start"|"end">;

const clearWidth=3.3, railHalf=3.35, margin=.25, shoulder=.25;
const start=urbanExamples.find(e=>e.name==="Tram boulevard");assert(start);
const map=start.map, elevationId="Rail-viaduct";
assert(map.features.some(x=>x.kind==="line"&&x.id===elevationId&&x.width===21&&x.height===7.2));

const box=(p:readonly X[]):Box=>({
 xmin:Math.min(...p.map(x=>x.x)),
 xmax:Math.max(...p.map(x=>x.x)),
 zmin:Math.min(...p.map(x=>x.z)),
 zmax:Math.max(...p.map(x=>x.z)),
});
const hits=(a:Box,b:Box)=>a.xmin<b.xmax&&b.xmin<a.xmax&&a.zmin<b.zmax&&b.zmin<a.zmax;
const point=(a:X,b:X)=>({x:b.x-a.x,z:b.z-a.z});
function collide(a:readonly X[],b:readonly X[]) {
 if(!hits(box(a),box(b)))return false;
 for(const p of [a,b])for(const [k,first] of p.entries()){
  const next=p[(k+1)%p.length]; if(!next)continue;
  const d=point(first,next);
  if(Math.hypot(d.x,d.z)<1e-8)continue;
  const p0=a.map(v=>v.x*d.z-v.z*d.x), p1=b.map(v=>v.x*d.z-v.z*d.x);
  if(Math.max(...p0)<=Math.min(...p1)+1e-8||Math.max(...p1)<=Math.min(...p0)+1e-8)return false;
 }
 return true;
}
function clipY(p:readonly P[],y:number,keepHigh:boolean):P[]{
 const out:P[]=[];const inside=(x:P)=>keepHigh?x.y>=y:x.y<=y;
 let a=p.at(-1);if(!a)return out;
 for(const b of p){
  if(inside(a)!==inside(b)){
   const t=(y-a.y)/(b.y-a.y);
   out.push({x:a.x+(b.x-a.x)*t,y,z:a.z+(b.z-a.z)*t});
  }
  if(inside(b))out.push(b);
  a=b;
 }
 return out;
}

/** Keep actual native triangles in the envelope a delivery-sized vehicle
 * occupies. No clipping is performed on the road or collision geometry. */
function solids(item:Instance):Tri[]{
 const out:Tri[]=[];
 for(const m of item.meshes)for(const s of m.surfaces??[]){
  if(!/^tram\.\d+\.(bay\.\d+\.(deck|girder|in\.parapet|out\.parapet)|support\.\d+\.(shaft|cap|curb|corbel|shoulder|left\.mast|right\.mast|left\.socket|right\.socket))$/.test(s.part))continue;
  const p=(k:number):P=>{
   const i=3*Number(m.indices[k]);
   return {x:Number(m.positions[i]),y:Number(m.positions[i+1]),z:Number(m.positions[i+2])};
  };
  for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i+=3){
   // Vertical support faces can still be barriers along an axis.
   const poly=clipY(clipY([p(i),p(i+1),p(i+2)],.045,true),4.5,false);
   if(poly.length>2)out.push({part:s.part,poly,box:box(poly)});
  }
 }
 return out;
}
function ribbon(t:Course,at:number,sign:number,lateral:number):X{
 const f=tramFrame(t,at);
 return {x:f.x+f.rx*sign*lateral,z:f.z+f.rz*sign*lateral};
}
function nativeBounds(page:{x:number;z:number}){
 const b=pageBounds(page);
 return {min:{x:b.min.x-128,z:b.min.z-128},max:{x:b.max.x+128,z:b.max.z+128}};
}
const key=(page:{x:number;z:number})=>page.x+":"+page.z;
function selected(m:VectorMap){
 const {prepared,issues}=prepareMap(m);assert(prepared&&!issues.length);
 const unique=new Map<string,{p:RoadPiece;t:Course}>();
 const pages=Array.from({length:8},(_,i)=>i-4).flatMap(z=>[-3,-2].map(x=>({x,z})));
 for(const page of pages){
  const local=prepared.forPage(page);
  const records=streets({bounds:pageBounds(page),map:local,contextAt:prepared.contextAt,reservations:[]},surfaceFor(local));
  for(const p of records.pieces){
   if(key(owner(p.at))!==key(page))continue;
   const t=p.route.tram?.find(s=>s.id===elevationId);if(t)unique.set(p.id,{p,t});
  }
 }
 return {ready:prepared,pieces:[...unique.values()].sort((a,b)=>a.t.start-b.t.start)};
}
/** @param p - One planned road. @returns Unpartitioned control stock from
 * exactly the same drawn and retained dimensions, not from a second map. */
const original=(p:RoadPiece)=>({...p.route,links:p.route.links.map(l=>{const {raisedTramRoadBands:_,...old}=l;return old;})});

/** @param owner - Signed mesh placement. @param p - Its surveyed boundary.
 * @returns The native boundary in world metres and opposing-frame convention. */
function worldPort(owner:RoadPiece, p:RoutePort):RoutePort {
 const c=Math.cos(owner.yaw),s=Math.sin(owner.yaw);
 const rotate=([x,y,z]:RoutePort["center"]):RoutePort["center"]=>[c*x+s*z,y,c*z-s*x];
 const [x,y,z]=rotate(p.center);
 return {...p,forward:rotate(p.forward),right:rotate(p.right),up:rotate(p.up),
  center:[owner.at.x+x,owner.at.y+y,owner.at.z+z]};
}

/** @param m - Indexed mesh stock. @param part - One stable native tag.
 * @returns Ordered native triangles, independent of array or material batch offsets. */
function tagged(m:Instance["meshes"],part:string){
 return m.flatMap(v=>v.surfaces?.filter(s=>s.part===part).flatMap(s=>
  Array.from(v.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)).map(i=>
   [v.positions[3*i],v.positions[3*i+1],v.positions[3*i+2]]))??[]);
}

/** @param drawing - Editor map with a signed corridor but no lane count.
 * @param priorLane - Equal-lane section that general roadway infers from it.
 * @param verifyOriginal - Keep the exact historical 21 m output assertion.
 * @returns After the real wheel envelopes, unchanged perpendicular
 * aprons, lateral sockets and every cross-owner mate are verified. */
async function checkSupportedStreet(drawing:VectorMap,priorLane:number,verifyOriginal=false){
const q=selected(drawing);
assert(q.pieces.length>9);
const g=openVectorGeneration(drawing), cache=new Map<string,PageResult>();
 let sampleCount=0, missing=0, blockers=0, hubs=0, ordinary=0, minStripWidth=Infinity;
let firstBad:unknown=null;
const seams:{p:RoadPiece;t:Shape;incoming:RoutePort[];outgoing:RoutePort[]}[]=[];
let centreRemoved=0, preservedAprons=0, physicalBandSockets=0;
for(const {p,t} of q.pieces){
 const page=owner(p.at),k=key(page);
 let r=cache.get(k);
 if(!r){r=await g.page({page,lod:1});cache.set(k,r);}
 assert.deepEqual(r.issues,[]);
 const i=r.instances.find(i=>i.id===p.id);assert(i,p.id);
 const c=q.ready.contextAt(p.at);
 const projected=projectStreet(p.route,c,1);
 const previous=projectStreet(original(p),c,1);
 assert.deepEqual(projected.ports.filter(v=>v.surface==="walk"),previous.ports.filter(v=>v.surface==="walk"));
 const originalMotor=previous.ports.filter(q=>q.surface==="road");
 const newMotor=projected.ports.filter(q=>q.surface==="road");
 const worldSide=(v:X)=>offset(p.at,p.yaw,v.x,v.z);
 const bank=(at:0|1)=>{
  const center=ribbon(t,at,1,0);
  const near=originalMotor.find(o=>Math.hypot(o.center[0]-center.x,o.center[2]-center.z)<.01);
  assert(near,JSON.stringify({id:i.id,at,center}));
  const f=tramFrame(t,at), flow=[-f.rz, f.rx] as const;
  const incidence=near.forward[0]*flow[0]+near.forward[2]*flow[1];
  assert(Math.abs(incidence-(at===0?-1:1))<1e-7,JSON.stringify({id:i.id,at,incidence}));
  const laneWidth=near.profile?.laneWidth??0, lanes=near.profile?.lanes??0;
  const shore=near.width/2-shoulder-clearWidth/2;
  assert(lanes===5&&Math.abs(laneWidth-priorLane)<1e-6);
  // Both existing footways and outer edge boundaries remain unchanged.
  assert(Math.abs(shore-(lanes*laneWidth-clearWidth)/2)<1e-6);
  assert(!newMotor.find(o=>o.id===near.id),"Former obstructed centre port survived " + near.id);
  const ports=[-1,1].map(sign=>{
   const spot=ribbon(t,at,sign,shore);
   const port=newMotor.find(o=>Math.hypot(o.center[0]-spot.x,o.center[2]-spot.z)<.001);
   assert(port,JSON.stringify({id:i.id,at,spot,known:newMotor.map(o=>o.id)}));
   assert(Math.abs(port.width-clearWidth)<1e-6&&port.profile?.lanes===1);
   assert.deepEqual(port.forward,near.forward);
   const along=port.right[0]*f.rx+port.right[2]*f.rz;
   const expected=sign*along*(port.id.includes(".start.")?-1:1);
   assert(port.id.endsWith(expected>0?".motor.forward":".motor.reverse"),port.id);
   return worldPort(p,port);
  });
  physicalBandSockets+=ports.length;
  minStripWidth=Math.min(minStripWidth,near.width/2-railHalf-margin-shoulder);
  return {shore,ports};
 };
 const a=bank(0),b=bank(1);
 const assembly=new SurfaceGrid(nativeBounds(page));
 for(const m of i.meshes)for(const _ of assembly.add(i,m)){}
 assert(i.meshes.some(m=>m.material==="routes:guideway"&&m.indices.length>0),i.id);
 assert(i.meshes.some(m=>m.surfaces?.some(s=>/^tram\.\d+\.bay\.\d+\.deck$/.test(s.part))),i.id);
 const live=solids(i);
 if(p.classId==="junction"){
  hubs++;
  // Unrelated perpendicular ports and the supporting apron survive exactly
  // at the existing open crossing, not merely its classification.
  if(p.route.links.length>2){
   const cross=originalMotor.filter(o=>
      Math.hypot(o.center[0]-t.a.x,o.center[2]-t.a.z)>.01&&
      Math.hypot(o.center[0]-t.b.x,o.center[2]-t.b.z)>.01);
   assert(cross.length>0);
   for(const port of cross)assert.deepEqual(newMotor.find(o=>o.id===port.id),port);
   const prior=tagged(previous.meshes,"network.hub.n0.apron");
   assert(prior.length>0 && prior.length===tagged(projected.meshes,"network.hub.n0.apron").length);
   assert.deepEqual(tagged(projected.meshes,"network.hub.n0.apron"),prior);
   preservedAprons++;
  }
 }else{
  ordinary++;
  if (!verifyOriginal) {
   // The Drive sampler also treats each intact road quad as a spawn
   // strip. Nothing may advertise a phantom 20 cm asphalt fragment.
   assert(assembly.lanes.length>0);
   const lateral=new Set(assembly.lanes.map(v=>Math.round(relative(p.at,p.yaw,v).x*1000)));
   assert.deepEqual([...lateral].sort((a,b)=>a-b),[-6100,6100]);
  }
  for(const f of [.2,.5,.8])for(const x of [-.85,0,.85]){
   const v=worldSide(ribbon(t,f,1,x));
   assert(assembly.sample(v.x,v.z,p.at.y)?.kind!=="road",i.id);
   centreRemoved++;
  }
 }
 const at=(t0:number)=>a.shore+(b.shore-a.shore)*t0;
 const n=Math.ceil((t.end-t.start)/.48);
 assert(n>0&&n<=500);
 for(const sign of [-1,1]){
  for(let j=0;j<=n;j++){
   const f=j/n,x=at(f);
   for(const w of [-1.62,-.81,0,.81,1.62]){
    const v=ribbon(t,f,sign,x+w),wpos=worldSide(v),p0=assembly.sample(wpos.x,wpos.z,p.at.y);
    sampleCount++;
    if(p0?.kind==="road"&&Math.abs(p0.y-p.at.y)<.02)continue;
    missing++;firstBad??={id:p.id,at:f,side:sign,v,road:p0};
   }
   if(j===n)continue;
   const next=(j+1)/n,nx=at(next);
   const swept=[ribbon(t,f,sign,x-clearWidth/2),ribbon(t,next,sign,nx-clearWidth/2),
    ribbon(t,next,sign,nx+clearWidth/2),ribbon(t,f,sign,x+clearWidth/2)];
   const bounds=box(swept);
   const obstruction=live.find(({poly,box:b})=>hits(bounds,b)&&collide(swept,poly));
   if(obstruction){
    blockers++;firstBad??={id:p.id,at:f,side:sign,obstruction:obstruction.part,swept};
   }
  }
 }
 seams.push({p,t,incoming:a.ports,outgoing:b.ports});
}
let mates=0;
for(let k=1;k<seams.length;k++){
 const a=seams[k-1],b=seams[k];assert(a&&b);
 assert(Math.abs(a.t.end-b.t.start)<.001);
 const candidates=b.incoming.slice();
 for(const from of a.outgoing){
  const index=candidates.findIndex(to=>checkRoadJoin([from],[to]).ok);
  assert(index>=0,JSON.stringify({from,candidates}));
  candidates.splice(index,1);mates++;
 }
}
if (verifyOriginal) {
 assert(hubs===4&&ordinary===11&&mates===28&&physicalBandSockets===60&&sampleCount===20020);
 assert(cache.size===9&&centreRemoved===99&&minStripWidth>=4.64);
} else {
 assert(hubs>=4&&ordinary>=9&&mates>=24&&physicalBandSockets>=52&&sampleCount>=19_000);
 assert(cache.size>=8&&centreRemoved>=81&&minStripWidth>=4.14);
}
assert(preservedAprons>0&&missing===0&&blockers===0,JSON.stringify({missing,blockers,firstBad}));
}

it("connects two physically supported signed motor bands for the retained viaduct while preserving the perpendicular apron",async()=>{
 await checkSupportedStreet(map,3.3,true);
}, 60000);

it("keeps two actually driveable strips at the editor's unmodified 20 m elevated default",async()=>{
 // The same normal Tram boulevard drawing, changing only the properties
 // written when switching a fresh tram stroke to Elevated in the editor.
 const editorDefault:VectorMap={...map,features:map.features.map(f=>
  f.kind==="line"&&f.id===elevationId?{...f,width:20,height:7}:f)};
 const implicit:VectorMap={...editorDefault,features:editorDefault.features.map(f=>{
  if(f.kind!=="line"||f.id!==elevationId)return f;
  const {width:_,...rest}=f;
  return rest;
 })};
 const a=selected(editorDefault).pieces,b=selected(implicit).pieces;
 assert.deepEqual(a,b);
 assert(a.every(({p,t})=>t.width===20&&t.height===7&&
  p.route.links.filter(l=>l.raisedTramRoadBands).every(l=>l.width===20)));
 await checkSupportedStreet(editorDefault,3.1);
},60000);

it("diagnoses a real 18 m narrow editor layout without changing the original roadway",async()=>{
const smaller:VectorMap={...map,features:map.features.map((f)=>f.kind==="line"&&f.id===elevationId?{...f,width:18}:f)};
const narrow=selected(smaller);
const check=narrow.pieces.find(v=>v.p.classId==="road"&&v.p.at.z< -420&&v.p.at.z> -480);assert(check);
const nport=projectStreet(check.p.route,narrow.ready.contextAt(check.p.at),1).ports.find(v=>v.surface==="road");assert(nport);
const npage=await openVectorGeneration(smaller).page({page:owner(check.p.at),lod:1});
const placed=npage.instances.find(i=>i.id===check.p.id);assert(placed&&solids(placed).length);
const free=nport.width/2-railHalf-margin-shoulder;
assert(free<clearWidth,"18m counterexample must use actual signed lane widths");
assert(npage.issues.some(q=>q.code==="unsupported"&&q.source===elevationId&&q.message.includes("3.30 m")));
assert(!placed.meshes.some(m=>m.material==="routes:guideway"));
assert.deepEqual(projectStreet(check.p.route,narrow.ready.contextAt(check.p.at),1),
 projectStreet(original(check.p),narrow.ready.contextAt(check.p.at),1));
},15000);

for(const width of [20,21]) it("withholds " + width + " m of channelization on an authored sharp turn",async()=>{
 const sharp:VectorMap={...map,features:map.features.map(f=>
  f.kind==="line"&&f.id===elevationId?{...f,width,points:f.points.map((p,i)=>i===1?{...p,x:-150}:p)}:f)};
 const q=selected(sharp);
 const spot=q.pieces.find(({p})=>p.classId==="road"&&p.at.z< -375);
 assert(spot&&spot.p.route.links.every(link=>link.width===width&&!link.raisedTramRoadBands));
 const packet=await openVectorGeneration(sharp).page({page:owner(spot.p.at),lod:1});
 assert(packet.issues.some(i=>i.source===elevationId&&i.code==="unsupported"&&i.message.includes("ease the authored turn")));
 const old=packet.instances.find(i=>i.id===spot.p.id);
 assert(old&&!old.meshes.some(m=>m.material==="routes:guideway"));
 assert.deepEqual(projectStreet(spot.p.route,q.ready.contextAt(spot.p.at),1),
  projectStreet(original(spot.p),q.ready.contextAt(spot.p.at),1));
},15000);

it("keeps the headroom refusal at an independently supported 20 m corridor's low crossing",async()=>{
 const drawing:VectorMap={...map,features:map.features.map(f=>{
  if(f.kind!=="line")return f;
  if(f.id===elevationId)return {...f,width:20,height:7};
  return f.id==="Civic-collector"?{...f,points:[{x:-473,z:-411},{x:-100,z:-411},{x:480,z:-411}]}:f;
 })};
 const world=openVectorGeneration(drawing);
 const page=owner({x:-279,z:-411});
 const packet=await world.page({page,lod:2});
 const hub=packet.instances.find(i=>i.classId==="junction"&&Math.hypot(i.at.x+279,i.at.z+411)<1);
 assert(hub&&!hub.params?.tram&&hub.meshes.some(m=>m.material==="routes:road"));
 assert(packet.issues.some(i=>i.code==="conflict"&&i.source===elevationId&&i.message.includes("headroom")));
 assert(!packet.issues.some(i=>i.source===elevationId&&i.message.includes("3.30 m")));
},20000);

it("never enlarges an explicitly specified narrow lane in the native Routes builder",()=>{
 const graph:RoadNetwork={
  nodes:[{id:"a",at:[0,0,0]},{id:"b",at:[0,0,56]}],
  edges:[{id:"signed",from:"a",to:"b",section:{lanes:5,laneWidth:3.1,shoulder:.25}}],
 };
 const explicit=projectInterchange(graph,{},1);
 assert(explicit.ports.filter(p=>p.surface==="road").every(p=>
  p.profile?.lanes===5&&Math.abs((p.profile?.laneWidth??0)-3.1)<1e-7));
 assert.throws(()=>projectInterchange(graph,{},1,undefined,undefined,undefined,undefined,undefined,
  new Set(["signed"])),/Raised rail motor bands outside compatible carriageway/);
});

it("retains normal Routes sockets and supports a shallow two-mouth bend with physical central stock",()=>{
 const graph:RoadNetwork={
  nodes:[{id:"a",at:[0,0,-30]},{id:"b",at:[0,0,0],setback:11},{id:"c",at:[8,0,32]}],
  edges:[{id:"south",from:"a",to:"b"},{id:"north",from:"b",to:"c"}],
 };
 const edit={lanes:5,laneWidth:3.3,shoulder:.25,walkLeft:2,walkRight:1};
 for(const lod of [0,1,2] as const){
  const legacy=projectInterchange(graph,edit,lod);
  const native=projectInterchange(graph,edit,lod,undefined,undefined,undefined,undefined,undefined,
    new Set(["south","north"]), true);
  assert(legacy.ports.filter(p=>p.surface==="road").length===2&&!legacy.meshes.some(p=>p.material==="routes:guideway"));
  assert(native.ports.filter(p=>p.surface==="road").length===4);
  assert.deepEqual(native.ports.filter(p=>p.surface==="walk"),legacy.ports.filter(p=>p.surface==="walk"));
  assert(tagged(native.meshes,"network.hub.b.guideway").length>0);
  assert(tagged(native.meshes,"network.link.south.guideway").length>0);
  assert(tagged(native.meshes,"network.link.north.guideway").length>0);
  assert(tagged(native.meshes,"network.hub.b.apron").length>0);
  const guide=tagged(native.meshes,"network.hub.b.guideway");
  // Real convex clipped surfaces meet at an identical Y, not a second
  // positioned paint layer on underlying road. The marked paths stay outside.
  assert(guide.every((v)=>v[1]===0));
 }
});
