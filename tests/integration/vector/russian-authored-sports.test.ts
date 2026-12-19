import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { intersects, pageKey, windowBounds } from "../../../apps/client/generation/window";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const demo=russiaWorldExamples.find(x=>x.name.endsWith("District sports yard"))?.map;
if(!demo)throw Error("Missing editable community sports reserve");
const plan:VectorMap=demo;
const featureId="Public-sports-reserve";
const first={x:-1,z:0}, second={x:-1,z:-1};
const isCourt=(i:Instance)=>i.classId==="sports-court";
const isApproach=(i:Instance)=>i.params?.sportsApproach===true;
async function read(map:VectorMap,lod:1|2, reverse=false){
  const native=openVectorGeneration(map);
  const results=[];
  for(const page of reverse?[second,first]:[first,second]){
    const out=await native.page({page,lod});
    const stamp={page,lod,epoch:1,revision:1};
    const bytes=packetBytes(readPacket({result:out,elapsedMs:0,stamp},stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    results.push(out);
  }
  return {instances:results.flatMap(x=>x.instances),issues:results.flatMap(x=>x.issues)};
}
function bounds(i:Instance,part:string){
  let rx=Infinity,ex=-Infinity,rz=Infinity,ez=-Infinity,low=Infinity,high=-Infinity, seen=0;
  for(const m of i.meshes) for(const p of m.surfaces??[]){
    if(!p.part.startsWith(part))continue;
    for (let j=p.firstIndex;j<p.firstIndex+p.indexCount;j++){
      const k=Number(m.indices[j])*3;
      const x=Number(m.positions[k]),y=Number(m.positions[k+1]),z=Number(m.positions[k+2]);
      rx=Math.min(rx,x);ex=Math.max(ex,x);rz=Math.min(rz,z);ez=Math.max(ez,z);
      low=Math.min(low,y);high=Math.max(high,y);seen++;
    }
  }
  if(!seen)throw new Error("Missing physical surface "+part);
  return {rx,ex,rz,ez,low,high};
}

it("reserves authored sports stock and joins the real sidewalk at both detail settings", async()=>{
  let accepted:string|undefined;
  for(const lod of [1,2] as const){
    const p=await read(plan,lod,lod===2);
    expect(p.issues).toEqual([]);
    expect(p.instances.filter(isCourt)).toHaveLength(1);
    expect(p.instances.filter(isApproach)).toHaveLength(1);
    const court=p.instances.find(isCourt)!, mouth=p.instances.find(isApproach)!;
    const route=p.instances.find(i=>i.classId==="road"&&i.source==="District-collector"&&
      Math.hypot(i.at.x-mouth.at.x,i.at.z-mouth.at.z)<24);
    if(!route)throw Error("No actual receiver; the drawing alone is not a sidewalk");
    expect(court.source).toBe(featureId);
    expect(owner(court.at)).toEqual(owner(mouth.at));
    const identity=JSON.stringify([court.id,court.at,mouth.id,mouth.at]);
    if(accepted)expect(identity).toBe(accepted); else accepted=identity;
    expect(court.params).toMatchObject({width:21.4,depth:20,shade:true,rackCount:3,rimHeight:3.05});
    const pad=bounds(court,"floor.runoff"), roof=bounds(court,"shade.roof");
    expect(pad.ex-pad.rx).toBeCloseTo(21.4,4);
    expect(roof.rz).toBeGreaterThan(pad.rz+12.5);
    expect(roof.ex-roof.rx).toBeGreaterThan(3.5);
    expect(bounds(court,"seat.").high).toBeLessThan(roof.low);
    for(const name of ["shade.post.","rack.post.","seat.","basket.stand.foot"])
      expect(bounds(court,name).low).toBeCloseTo(pad.high,4);
    const grid = new SurfaceGrid({min:{x:-64,z:-16},max:{x:0,z:48}});
    for (const i of [court,mouth,route])for(const m of i.meshes)Array.from(grid.add(i,m));
    const d=Number(mouth.params?.depth)/2;
    for(const x of [-1.16,-.62,0,.62,1.16])for(let j=0;j<=70;j++){
      const z=-d-1.6+(2*d+2.7)*j/70;
      const point=offset(mouth.at,mouth.yaw,x,z);
      const hit=grid.sample(point.x,point.z);
      expect(hit?.kind).toBe("walk");
      expect(Math.abs((hit?.y??0)-5.23)).toBeLessThan(.025);
    }
    for(const raw of ["shade.post.","rack.post.","seat.","basket.stand.foot"]) {
      const b=bounds(court,raw);
      if(raw.startsWith("basket"))expect(b.ez).toBeLessThan(-7.0);
      else expect(b.rx>1.3||b.ex<-1.3).toBe(true);
    }
  }
}, 24_000);

it("does not add a stock court to the same neighbourhood with no explicit request",async()=>{
  const p=await read({...plan,features:plan.features.map(f=>f.id===featureId&&f.kind==="area"?{...f,required:[]}:f)},1);
  expect(p.issues).toEqual([]);
  expect(p.instances.some(i=>isCourt(i)||isApproach(i))).toBe(false);
},22_000);

it("rejects the authored court together with its approach if the receiving street loses the walk",async()=>{
  const edit={...plan,features:plan.features.map(f=>f.id==="District-collector"&&f.kind==="line"?
    {...f,width:5,context:{walkLeftDemand:0,walkRightDemand:0}}:f)};
  const failed=await read(edit,1);
  expect(failed.instances.some(i=>isCourt(i)||isApproach(i))).toBe(false);
  expect(failed.issues.some(i=>i.source===featureId&&i.code==="conflict")).toBe(true);
},22_000);

it("never claims an editor river cutting the public play or walk envelope",async()=>{
  const bank={kind:"line",role:"river",id:"Explicit-brook",width:10,
    points:[{x:-58,z:6},{x:8,z:6}]} as const;
  const failed=await read({...plan,features:[...plan.features,bank]},1);
  expect(failed.instances.some(i=>isCourt(i)||isApproach(i))).toBe(false);
  expect(failed.instances.some(i=>i.classId==="water")).toBe(true);
  expect(failed.issues.some(i=>i.source===featureId&&i.code==="conflict"), JSON.stringify(failed.issues)).toBe(true);
},22_000);


it("opens both authoring states with every dependency owner actually requested by the viewer",async()=>{
  const centre={x:-1,z:0}, crop=windowBounds(centre,0), lod=1 as const;
  let prior: { streets:string[]; homes:string[] } | undefined;
  for(const withDemand of [false,true]){
    const map=withDemand?plan:{...plan,features:plan.features.map(f=>
      f.id===featureId&&f.kind==="area"?{...f,required:[]}:f)};
    const session=openVectorGeneration(map);
    const pages=new Map<string,typeof centre>();
    const ids=new Set<string>();let total=0, courts=0, paths=0;
    const streets:string[]=[], homes:string[]=[];
    async function native(page:typeof centre, external:boolean){
      const result=await session.page({page,lod,...(external&&{crop})});
      expect(result.issues, JSON.stringify({page,withDemand,issues:result.issues})).toEqual([]);
      const stamp={page,lod,epoch:1,revision:1};
      total+=packetBytes(readPacket({result,elapsedMs:0,stamp},stamp));
      for(const i of result.instances){
        expect(ids.has(i.id)).toBe(false); ids.add(i.id);
        if(external&&!intersects(i,crop))continue;
        if(isCourt(i))courts++;
        if(isApproach(i))paths++;
        if(i.classId==="road"&&i.source==="District-collector")streets.push(i.id);
        if(i.classId==="house"||i.classId==="apartment")homes.push(JSON.stringify([i.id,i.at,i.yaw]));
      }
      if(!external)for(const p of result.dependencies)
        if(pageKey(p)!==pageKey(centre))pages.set(pageKey(p),p);
    }
    await native(centre,false);
    expect(pages.size).toBeGreaterThanOrEqual(2);
    expect(pages.size).toBeLessThanOrEqual(LIMITS.dependencyPages);
    for(const page of [...pages.values()].sort((a,b)=>a.x-b.x||a.z-b.z))await native(page,true);
    expect(total).toBeLessThanOrEqual(LIMITS.residentBytes);
    expect(streets.length).toBeGreaterThan(0);
    expect(homes.length).toBeGreaterThan(0);
    const occupied={streets:streets.sort(),homes:homes.sort()};
    if(prior)expect(occupied).toEqual(prior);else prior=occupied;
    expect(courts).toBe(withDemand?1:0);
    expect(paths).toBe(courts);
  }
},25_000);
