import {strict as check} from "node:assert";
import {it} from "vitest";
import {LIMITS,openVectorGeneration,pageBounds,type Instance,type VectorMap} from "@scenurgy/generation-pack";
import {russiaWorldExamples} from "../../../apps/client/generation/russia-world-examples";
import {SurfaceGrid} from "../../../apps/client/games/drive/surface";
import {packetBytes,readPacket} from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- measure the native doorway in its real site frame.
import {address,offset,relative} from "../../../asset-packs/generation/urban/metric";
// eslint-disable-next-line no-restricted-imports -- temporarily fail the one stock producer under test.
import { exteriorProviders } from "../../../asset-packs/generation/resolver";
// eslint-disable-next-line no-restricted-imports -- keep the standard road catalog in the failure fixture.
import { routeProviders } from "../../../asset-packs/generation/urban";
// eslint-disable-next-line no-restricted-imports -- preserve the remaining standard building environment in the failure fixture.
import { interiorProviders } from "../../../asset-packs/generation/interiors";
// eslint-disable-next-line no-restricted-imports -- isolate a narrow or mirrored bay without inventing map seed logic.
import {civicForecourt} from "../../../asset-packs/generation/urban/civic-forecourt";
const original = russiaWorldExamples.find(e=>e.name.endsWith("American and Russian districts"))?.map;
check.ok(original);
const page={x:-1,z:-1};
const b=address("Border-towns","parcel",-1,-1,"s",1), a=address("Border-towns","parcel",-1,-1,"s",0);
const ids=[b+":civic-square:hall",b+":civic-square:court",b+":civic-square:approach"];
const meeting=b+":civic-square:court:meeting:";

/** @param items - Native installed page, not unbuilt leases.
 * @param court - Actual raised slab and coordinate frame.
 * @param grid - Physical walking triangles used by the game.
 * @returns Stable centres and walk count for cross-LOD comparison. */
function meetingWalk(items:readonly Instance[],court:Instance,grid:SurfaceGrid) {
  const shop=items.find(i=>i.id===a);
  check.ok(shop);
  const side=Math.sign(relative(court.at,court.yaw,shop.at).x);
  const seat=items.find(i=>i.id===b+":civic-square:seat:"+String(side));
  check.ok(seat);
  const seatAt=relative(court.at,court.yaw,seat.at);
  const fittings=items.filter(i=>i.id.startsWith(meeting));
  check.equal(fittings.length,3);
  const statue=fittings.find(i=>i.providerId==="public-space.statue");
  check.ok(statue&&statue.id===meeting+"statue");
  const beds=fittings.filter(i=>i.providerId==="streetscape.planter");
  check.equal(beds.length,2);
  const centre=relative(court.at,court.yaw,statue.at);
  const halfWidth=Number(court.params?.width)/2, halfDepth=Number(court.params?.depth)/2;
  check.ok(side*centre.x>4.09 && Math.abs(centre.z-seatAt.z)<.001);
  check.ok(Math.abs(statue.yaw-court.yaw)<.001);
  // Measure only indexed material: nearby furniture can share a vertex stream.
  const extent=(item:Instance)=>{
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,bottom=Infinity;
    for(const mesh of item.meshes)for(const v of mesh.indices){
      const p=relative(court.at,court.yaw,offset(item.at,item.yaw,
        Number(mesh.positions[3*v]),Number(mesh.positions[3*v+2])));
      x0=Math.min(x0,side*p.x); x1=Math.max(x1,side*p.x);
      z0=Math.min(z0,p.z); z1=Math.max(z1,p.z);
      bottom=Math.min(bottom,item.at.y+Number(mesh.positions[3*v+1]));
    }
    check.ok(Math.abs(bottom-5.23)<.002,item.id+" has no foot on the court");
    check.ok(x0>=2.2 && x1<=halfWidth && z0>=-halfDepth && z1<=halfDepth);
    return {x0,x1,z0,z1};
  };
  const stone=extent(statue), bench=extent(seat);
  const [back,front]=beds.map(extent).sort((a,b)=>a.z0-b.z0);
  check.ok(back && front && back.z1<bench.z0 && bench.z1<front.z0);
  const outside=Math.min(back.x0,front.x0,bench.x0);
  check.ok(outside-stone.x1>=1.9 && stone.z0>=-halfDepth+1.9 && stone.z1<=halfDepth-1.9);
  // Two longitudinal paths, joined across the front and back. Verify the
  // paving itself rather than treating an empty plan rectangle as a walk.
  const right=outside-.95, rear=stone.z0-.95, street=stone.z1+.95;
  let contacts=0;
  const visit=(x:number,z:number)=>{
    const p=offset(court.at,court.yaw,side*x,z);
    const floor=grid.sample(p.x,p.z,5.23);
    check.ok(floor && floor.kind==="walk" && Math.abs(floor.y-5.23)<.002);
    contacts++;
  };
  for(const d of [-.9,0,.9]){
    for(let i=0;i<=60;i++){
      const z=rear+(street-rear)*i/60;
      visit(d,z); visit(right+d,z);
      visit(right*i/60,rear+d); visit(right*i/60,street+d);
    }
  }
  return {contacts,anchors:fittings.map(i=>i.at)};
}

async function verifyPlaza(drawing:VectorMap,lod:0|1|2){
const session=openVectorGeneration(drawing);
const result=await session.page({page,lod});
check.deepEqual(result.issues,[]);
const stamp={page,lod,epoch:1,revision:1};
check.ok(packetBytes(readPacket({stamp,result,elapsedMs:0},stamp))<=LIMITS.pageBytes);
const [hall,court,approach]=ids.map(id=>result.instances.find(i=>i.id===id));
check.ok(hall&&court&&approach,"missing real civic square");
check.equal(hall.providerId,"russia.historic");
check.equal(hall.params?.upperUse,"civic");
check.ok(hall.params.floors===2||hall.params.floors===3);
check.ok(Number(court.params?.width)>=21&&Number(court.params?.depth)>=15);
check.equal(result.instances.find(i=>i.id===a)?.params?.purpose,"shop");

const grid=new SurfaceGrid(pageBounds(page));
for(const i of result.instances) if (i.classId==="road"||i.classId==="junction"||i.classId==="public-paving")
 for(const m of i.meshes) Array.from(grid.add(i,m));
const padded=(i:Instance)=>relative(hall.at,hall.yaw,i.at).z+Number(i.params?.depth)/2;
const shade=result.instances.filter(i=>i.id.startsWith(b+":civic-square:shade"));
check.ok(shade.length>0&&shade.every(i=>i.at.y===5));
const finish=padded(approach);
const start=Number(hall.params.depth)/2+.025;
const joint=padded(court);
let tested=0;
for(const x of [-.55,0,.55]) {
  for(let z=start;z<finish+.36;z+=.105) {
    const p=offset(hall.at,hall.yaw,x,z);
    const floor=grid.sample(p.x,p.z,5.23);
    if(!floor||floor.kind!=="walk"||Math.abs(floor.y-5.23)>.021)
      throw Error("gap "+JSON.stringify({x,z,joint,finish,start,floor,p}));
    tested++;
  }
  for(const z of [joint-.008,joint+.008,finish-.008,finish+.008]) {
    const p=offset(hall.at,hall.yaw,x,z);
    const floor=grid.sample(p.x,p.z,5.23);
    if(!floor||floor.kind!=="walk"||Math.abs(floor.y-5.23)>.021)
      throw Error("edge "+JSON.stringify({x,z,joint,finish,start,floor,p}));
  }
}
const stairs=new Map<string,{y:number,z0:number,z1:number,x0:number,x1:number}>();
for(const mesh of hall.meshes) {
  for(const range of mesh.surfaces??[]){
    if(!/\.portal\.(stoop|step\d+)(?:$|\.)/.test(range.part))continue;
    const key=range.part;
    const sum=stairs.get(key)??{y:-Infinity,z0:Infinity,z1:-Infinity,x0:Infinity,x1:-Infinity};
    for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++){
      const n=3*Number(mesh.indices[i]),x=Number(mesh.positions[n]),y=Number(mesh.positions[n+1]),z=Number(mesh.positions[n+2]);
      sum.y=Math.max(sum.y,y);sum.x0=Math.min(sum.x0,x);sum.x1=Math.max(sum.x1,x);
      sum.z0=Math.min(sum.z0,z);sum.z1=Math.max(sum.z1,z);
    }
    stairs.set(key,sum);
  }
}
check.equal(stairs.size,3);
const lifts=[...stairs.values()].sort((a,b)=>a.y-b.y);
check.ok(lifts.every(t=>t.x0<=-.58&&t.x1>=.58));
for(let i=1;i<lifts.length;i++){
  const down=lifts[i-1], up=lifts[i];
  check.ok(down&&up&&Math.abs(down.z0-up.z1)<.012&&up.y-down.y<=.16);
}
check.ok(lifts.some(t=>t.z0<=start+.05&&t.z1>=start+.12&&t.y>=.40&&t.y<=.43));
check.ok(tested>=780);
return {pivot:hall.at,treads:lifts.length,walk:tested,pocket:meetingWalk(result.instances,court,grid)};
}

it("connects a real civic hall and its treads to a paired native frontage",async()=>{
 const baseline = await verifyPlaza(original,1);
 const near = await verifyPlaza(original,0);
 const far = await verifyPlaza(original,2);
 check.deepEqual(near,baseline);
 check.deepEqual(far,baseline);
},30_000);

it("does not displace the existing works, theater, and store in River Town",async()=>{
 const town=russiaWorldExamples.find(e=>e.map.seed===23041&&!e.map.context?.winter)?.map;
 check.ok(town);
 const r=await openVectorGeneration(town).page({page:{x:-1,z:0},lod:1});
 const lot=address("River-town","parcel",0,0,"e",1);
 const store=address("River-town","parcel",0,0,"e",0);
 check.deepEqual(r.issues,[]);
 check.ok(r.instances.some(i=>i.id===lot+":crane"&&i.classId==="tower-crane"));
 check.ok(r.instances.some(i=>i.id===store&&i.params?.purpose==="shop"));
 check.ok(r.instances.some(i=>i.params?.purpose==="theatre"));
 check.ok(r.instances.every(i=>!i.id.startsWith(lot+":civic-square:")));
},30_000);

it("respects a later editor area instead of reserving an automatic civic hall through it",async()=>{
 const authored:VectorMap={...original,features:[...original.features,{
  id:"Keep-quiet-block",kind:"area",role:"context",priority:4,context:{density:0},
  points:[{x:-40.86,z:-20.55},{x:-40.64,z:-20.55},{x:-40.64,z:-20.24},{x:-40.86,z:-20.24}],
 }]};
 const r=await openVectorGeneration(authored).page({page,lod:1});
 check.deepEqual(r.issues,[]);
 check.ok(r.instances.every(i=>!i.id.startsWith(b+":civic-square:")));
 check.ok(r.instances.some(i=>i.id===a&&i.params?.purpose==="shop"));
},30_000);

it("restores the old live parcel if the native hall cannot be resolved",async()=>{
 const historic=exteriorProviders.find(p=>p.id==="russia.historic");
 check.ok(historic);
 let rejected=0;
 const providers=[...routeProviders,...interiorProviders,...exteriorProviders.map(p=>p===historic?{
   ...p,build:async (request: Parameters<typeof p.build>[0])=>{
     if(request.id!==ids[0])return p.build(request);
     rejected++;
     return {issue:{code:"unsupported" as const,source:request.id,message:"Civic sample omits the hall."}};
   },
 }:p)];
 const r=await openVectorGeneration(original,{includeDefaults:false,providers}).page({page,lod:1});
 check.equal(rejected,1);
 check.deepEqual(r.issues,[]);
 check.ok(r.instances.some(i=>i.id===b&&i.providerId==="russia.historic"));
 check.ok(r.instances.some(i=>i.id===a&&i.params?.purpose==="shop"));
 check.ok(r.instances.every(i=>!i.id.startsWith(b+":civic-square:")));
},30_000);

it("retains a walkable permanent landmark but removes the seasonal beds in winter",async()=>{
  const winter={...original,context:{...original.context,winter:1,snow:.65}};
  const r=await openVectorGeneration(winter).page({page,lod:1});
  check.deepEqual(r.issues,[]);
  check.deepEqual(r.instances.filter(i=>i.id.startsWith(meeting)).map(i=>i.id),[meeting+"statue"]);
  check.ok(ids.every(id=>r.instances.some(i=>i.id===id)));
},30_000);

it("does not make the civic hall, seat or its planters depend on an optional statue provider",async()=>{
  const providers=[...routeProviders,...interiorProviders,...exteriorProviders.filter(p=>p.id!=="public-space.statue")];
  const r=await openVectorGeneration(original,{includeDefaults:false,providers}).page({page,lod:1});
  check.deepEqual(r.issues,[]);
  check.ok(ids.every(id=>r.instances.some(i=>i.id===id)));
  check.deepEqual(r.instances.filter(i=>i.id.startsWith(meeting)).map(i=>i.classId),["planter","planter"]);
},30_000);

it("mirrors the meeting place and protects tight, low-detail and unplanted bays",()=>{
  const reserve=(width:number,side:number,detail=.85,plantCover=1)=>{
    const slab={id:"court",at:{x:52,z:65},width,depth:21,options:[]};
    const seat={id:"seat",at:offset(slab.at,.25,side*(width/2-1.37),0),
      width:1.42,depth:3.24,step:.23,options:[]};
    return civicForecourt(slab,seat,.25,()=>({urbanDetail:detail,plantCover}),()=>.3)
      .map(i=>relative(slab.at,.25,i.at));
  };
  check.deepEqual(reserve(18,1),[]);
  check.deepEqual(reserve(24,1,0),[]);
  check.equal(reserve(24,1,.85,0).length,1);
  const left=reserve(24,-1),right=reserve(24,1);
  check.equal(left.length,3);
  check.equal(right.length,3);
  left.forEach((v,i)=>{
    const w=right[i];
    check.ok(w&&Math.abs(v.x+w.x)<.001&&Math.abs(v.z-w.z)<.001);
  });
});
