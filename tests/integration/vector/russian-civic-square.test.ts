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
const original = russiaWorldExamples.find(e=>e.name.endsWith("American and Russian districts"))?.map;
check.ok(original);
const page={x:-1,z:-1};
const b=address("Border-towns","parcel",-1,-1,"s",1), a=address("Border-towns","parcel",-1,-1,"s",0);
const ids=[b+":civic-square:hall",b+":civic-square:court",b+":civic-square:approach"];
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
return {pivot:hall.at,treads:lifts.length,walk:tested};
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
