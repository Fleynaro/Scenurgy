import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, type Area, type Bounds, type Instance, type Line, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { owner, validateMap } from "@scenurgy/generation-pack/authoring";
import { pointInPolygon } from "../../../asset-packs/generation/core/geometry";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { publicTownPorts } from "../../../asset-packs/generation/core/road-ports";
import { caveReservations, surfaceFor } from "../../../asset-packs/generation/terrain";
import { rect } from "./rural-road-audit";

const prefix="~auto:rural-road:editor:";
const mine=(f:{ id:string }):f is Line=>f.id.startsWith(prefix);
const distance=(a:XZ,b:XZ)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a:XZ,b:XZ,r:number):XZ=>({x:a.x+(b.x-a.x)*r,z:a.z+(b.z-a.z)*r});
const cases=[
  { seed:144, region:"russia", x:-395,z:-44,w:222,d:223,receiver:"~auto:-1:0:region" },
  { seed:23041,region:"russia",x:-533.755,z:-54.219,w:208,d:220,receiver:"~auto:-1:1:region" },
] as const;
function drawing(seed:number,x:number,z:number,w:number,d:number,region:"russia"|"american"="russia"){
  const zone:Area={kind:"area",role:"settlement",id:"Editor-small-town",points:rect(x-w/2,z-d/2,w,d)};
  const center={x,z}, map:VectorMap={version:1,mode:"exterior",seed,context:{region,era:"modern",density:.57,warmth:.48},features:[zone]};
  return {zone,map,center};
}
function prepare(map:VectorMap) {
  const p=prepareMap(map);
  assert.deepEqual(p.issues,[]);
  assert(p.prepared);
  return p.prepared;
}
function baselineStreet(map:VectorMap){
  const p=prepare(map);
  return (bounds:Bounds)=>{
    const f=p.featuresFor(bounds);
    const bare={...f,features:f.features.filter(i=>!mine(i))},surface=surfaceFor(bare);
    return {map:bare,bounds,surface,contextAt:p.contextAt,reservations:caveReservations(bare,surface),
      ...(p.protectedLand && {protectedLand:p.protectedLand}),
      ...(p.landUseCovers && {landUseCovers:p.landUseCovers})};
  };
}
function driveY(i:Instance,at:XZ){
  let y=-Infinity;
  const c=Math.cos(i.yaw),s=Math.sin(i.yaw),dx=at.x-i.at.x,dz=at.z-i.at.z;
  const x=dx*c-dz*s,z=dx*s+dz*c;
  for(const m of i.meshes){
    if(m.material!=="routes:road")continue;
    const p=m.positions,k=m.indices;
    for(let n=0;n<k.length;n+=3){
      const a=3*k[n]!,b=3*k[n+1]!,c=3*k[n+2]!;
      const u=p[b]!-p[a]!,v=p[b+2]!-p[a+2]!,r=p[c]!-p[a]!,t=p[c+2]!-p[a+2]!,det=u*t-v*r;
      if(Math.abs(det)<1e-10)continue;
      const dx=x-p[a]!,dz=z-p[a+2]!,alpha=(dx*t-dz*r)/det,beta=(u*dz-v*dx)/det;
      if(Math.min(alpha,beta,1-alpha-beta)>=-1e-5)
        y=Math.max(y,i.at.y+p[a+1]!+alpha*(p[b+1]!-p[a+1]!)+beta*(p[c+1]!-p[a+1]!));
    }
  }
  return y;
}

for(const c of cases)it("resolves a real authored-town outlet in both owner orders, seed "+c.seed,async()=>{
  const {zone,map,center}=drawing(c.seed,c.x,c.z,c.w,c.d,c.region);
  const first=prepare(map), at=owner(center);
  assert.deepEqual(first.map.features,validateMap(map).map?.features,"the optional country road is not saved as Director input");
  const routes=first.forPage(at).features.filter(mine);
  assert.equal(routes.length,1);
  const route=routes[0]!, receiver=first.forPage(owner(route.points.at(-1)!)).features.find(f=>f.id===c.receiver);
  assert(receiver?.kind==="area"&&["settlement","city"].includes(receiver.role));
  const origin=route.points[0]!,target=route.points.at(-1)!;
  assert(pointInPolygon(origin,zone.points)&&pointInPolygon(target,receiver.points));
  assert(publicTownPorts(zone,baselineStreet(map)).some(p=>distance(p.at,origin)<.00002),
    "the first point must be on a genuine preexisting native town street");
  assert(route.points.slice(1,-1).some(p=>!pointInPolygon(p,zone.points)&&!pointInPolygon(p,receiver.points)));
  assert(distance(origin,target)>=220);
  const mid=route.points[Math.floor(route.points.length/2)]!;
  const order=[origin,mid,target] as const, backwards=prepare(map);
  for(const p of order.slice().reverse())
    assert.deepEqual(backwards.forPage(owner(p)).features.filter(mine),[route],"no observer-dependent clipped stub");

  const run=openVectorGeneration(map);
  for(const [i,p] of order.entries()){
    const page=owner(p),lod=2;
    const result=await run.page({page,lod});
    const stamp={page,lod,epoch:i+1,revision:1} as const;
    const bytes=packetBytes(readPacket({stamp,result,elapsedMs:1},stamp));
    assert.deepEqual(result.issues,[]);
    assert(bytes<16*1024*1024);
    const actual=result.instances.filter(x=>x.source===route.id && x.providerId==="routes:network");
    assert(actual.length,i===1?"country segment is actually loaded":"public approach is actually loaded");
    assert(actual.some(x=>x.meshes.some(m=>m.material==="routes:road")));
    const deck=Math.max(...result.instances.filter(x=>x.providerId==="routes:network").map(r=>driveY(r,p)));
    assert(deck>=5.06&&deck<=5.11,"the centreline probe must contact actual pavement: "+JSON.stringify({p,deck}));
    if(i!==1)assert(result.instances.some(r=>r.classId==="junction"&&distance(r.at,p)<.003));
  }
},25_000);

it("preserves explicitly drawn continuations and refuses an unsafe crossing through a broad lake",()=>{
  const {map,center}=drawing(144,-395,-44,222,223);
  const original=prepare(map).forPage(owner(center)).features.filter(mine);
  assert.equal(original.length,1);
  const outgoing:Line={kind:"line",role:"road",id:"Drawn-both-ends",width:8.6,continuation:"both",
    points:[{x:-610,z:-44},{x:-390,z:-44},{x:-260,z:-44}]};
  const authored=prepare({...map,features:[...map.features,outgoing]});
  assert.deepEqual(authored.map.features.find(f=>f.id===outgoing.id),outgoing);
  assert.deepEqual(authored.forPage(owner(center)).features.filter(mine),[]);
  const lake:Area={kind:"area",role:"lake",id:"Enclosed-lake",points:rect(-755,-270,209,640)};
  const wet=prepare({...map,features:[...map.features,lake]}).forPage(owner(center));
  const routes=wet.features.filter(mine);
  assert.notDeepEqual(routes,original,"do not keep the obstructed alignment");
  const ground=surfaceFor(wet);
  for(const r of routes)for(const [i,x] of r.points.entries()){
    const y=r.points[i+1];if(!y)continue;
    const n=Math.ceil(distance(x,y)/4);
    for(let q=0;q<=n;q++)assert(ground.wetDistance(mix(x,y,q/n))>Math.max(9, r.width??7));
  }
});

it("retains a named lot's land-use gate instead of taking it for public pavement",()=>{
  const {map,center}=drawing(144,-395,-44,222,223);
  const first=prepare(map).forPage(owner(center)).features.filter(mine);
  assert.equal(first.length,1);
  const lot:Area={kind:"area",role:"district",id:"Signed-gardens",context:{landUse:"residential"},
    points:rect(-751,-240,194,601)};
  const signed=prepare({...map,features:[...map.features,lot]});
  assert.deepEqual(signed.map.features.find(f=>f.id===lot.id),lot);
  assert.notDeepEqual(signed.forPage(owner(center)).features.filter(mine),first,
    "the primary proposed road would cut the signed lot");
});

it("keeps an unsafe or missing US connector absent without losing its ordinary country route",()=>{
  const {map,center}=drawing(127,-6,14.5,260,269,"american");
  const p=prepare(map);
  assert.deepEqual(p.forPage(owner(center)).features.filter(mine),[]);
  const current=p.featuresFor({min:{x:-1800,z:-1800},max:{x:1800,z:1800}}).features;
  const old=current.find(f=>f.id==="~auto:rural-road:~auto:1:0:region:~auto:2:1:region");
  assert(old?.kind==="line"&&old.points.length>12);
  assert(Math.abs(old.points[0]!.x-940.658)<.001);
});
