import { createResolver, openVectorGeneration, pageBounds, type Area, type Bounds,
 type Instance, type Line, type Resolve, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- Exercise a refused native frontage on the same signed survey.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Preserve native neighbour ownership in the injected resolution.
import { owner } from "../../../asset-packs/generation/core/geometry";

const p=(x:number,z:number)=>({x,z});
const box=(a:number,b:number,c:number,d:number)=>[p(a,b),p(c,b),p(c,d),p(a,d)];
const city:Area={id:"industry-city",kind:"area",role:"city",points:box(-680,-680,1320,680)};
const belt:Area={id:"industry-east-bank",kind:"area",role:"district",points:box(742,-260,1250,266),
 context:{industry:.92,landUse:"industrial"}};
const road:Line={id:"industry-service-road",kind:"line",role:"road",width:12,points:[p(836,-250),p(836,250)]};
const side:Line={id:"district-lateral-service",kind:"line",role:"road",width:10,
 points:[p(836,143),p(1100,143),p(1100,236)]};
const tag=":workday-frontage:";
const pages=[p(7,-1),p(7,0),p(8,-1),p(8,0)];

/** @param seed - Ordinary native map seed. @param lateral - Includes another
 * signed service access in that city. @param industry - Effective intensity.
 * @returns World Editor map input, not a manually installed destination. */
const map=(seed:number,lateral:boolean,industry=.92):VectorMap=>({
 version:1,mode:"exterior",seed,context:{era:"modern",region:"russia",density:.65},
 features:[city,{...belt,context:{...belt.context,industry}},road,...(lateral?[side]:[])],
});

/** @param item - Native actor and yaw. @param x - Transverse metres.
 * @param z - Axial metres. @returns World point in the signed footprint. */
function world(item:Instance,x:number,z:number){
 const c=Math.cos(item.yaw),s=Math.sin(item.yaw);
 return p(item.at.x+c*x+s*z,item.at.z-s*x+c*z);
}

/** @param n - The real position ID. @param asset - Placed mesh actor.
 * @param m - Mesh holding indexed geometry. @returns True world vertex. */
function vertex(n:number,asset:Instance,m:Instance["meshes"][number]){
 return {...world(asset,Number(m.positions[n*3]),Number(m.positions[n*3+2])),
  y:asset.at.y+Number(m.positions[n*3+1])};
}

/** @param items - Native floor tiles or actual street actors.
 * @param at - Independent probe. @param material - Expected support material.
 * @returns Height supported by an upward actual triangle, never AABB height. */
function surface(items:readonly Instance[],at:XZ,material:RegExp){
 let best=-Infinity;
 for(const i of items)for(const m of i.meshes){
  if(!material.test(m.material??""))continue;
  for(let j=0;j<m.indices.length;j+=3){
   const a=vertex(Number(m.indices[j]),i,m),b=vertex(Number(m.indices[j+1]),i,m),c=vertex(Number(m.indices[j+2]),i,m);
   const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z,det=ux*vz-uz*vx;
   if(det>=-1e-8)continue;
   const u=((at.x-a.x)*vz-(at.z-a.z)*vx)/det,v=(ux*(at.z-a.z)-uz*(at.x-a.x))/det;
   if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)best=Math.max(best,a.y+u*(b.y-a.y)+v*(c.y-a.y));
  }
 }
 return best;
}

/** @param items - Native geometry from the relevant signed owners.
 * @returns Assessed doors and repeatable floor positions under their feet. */
function verify(items:readonly Instance[]){
 const roads=items.filter(i=>i.classId==="road");
 const fronts=items.filter(i=>i.id.includes(tag)&&i.classId==="commercial");
 const manifest:unknown[]=[];
 for(const hall of fronts){
  const prefix=hall.id.split(tag)[0]+tag,group=items.filter(i=>i.id.startsWith(prefix));
  const floor=group.filter(i=>i.classId==="public-paving");
  expect(floor.length).toBe(4);
  const join=floor.find(i=>i.id.endsWith(":street-join"));
  if(!join)throw Error("Missing street join at "+hall.id);
  const role=String(hall.params?.groundUse),front=Number(hall.params?.depth)/2;
  expect(["hospitality","retail"]).toContain(role);
  const entry=hall.meshes.flatMap(m=>m.surfaces?.flatMap(s=>s.part.includes(".entry.frame")?
    Array.from(m.indices.slice(s.firstIndex,s.firstIndex+s.indexCount),n=>vertex(n,hall,m)):[])??[])
    .filter(v=>Math.abs(v.y-hall.at.y)<.002);
  expect(entry.length).toBeGreaterThan(1);
  for(const v of entry)expect(Math.abs(surface(floor,v,/^paving$/)-v.y)).toBeLessThan(.003);
  const d=Number(join.params?.depth),len=Math.hypot(join.at.x-hall.at.x,join.at.z-hall.at.z)+d/2;
  expect(Number.isFinite(len)).toBe(true);
  for(const x of [-.88,0,.88]){
   for(let z=front+.24;z<len-.028;z+=.13)
    expect(Math.abs(surface(floor,world(hall,x,z),/^paving$/)-hall.at.y)).toBeLessThan(.003);
   // The first centimetres sit on the native outer kerb, not its walk
   // material. Probe both sides of that material seam at the same grade.
   const seam=surface(roads,world(join,x,d/2+.04),/^routes:(walk|kerb|verge)$/);
   const walk=surface(roads,world(join,x,d/2+.18),/^routes:walk$/);
   expect(Math.abs(seam-hall.at.y)).toBeLessThan(.012);
   expect(Math.abs(walk-hall.at.y)).toBeLessThan(.012);
  }
  expect(group.some(i=>i.classId===(role==="hospitality"?"park-table":"cycle-rack"))).toBe(true);
  manifest.push([hall.id,role,floor.map(i=>[i.id,i.at,i.params])]);
 }
 return {fronts,manifest};
}

it("realizes two distinct workday programmes and keeps exact floor positions across LODs",async()=>{
 let total=0;const roles=new Set();
 for(const [seed,side] of [[1,true],[3,false]] as const){
  let ref:unknown[]|undefined;
  const job=openVectorGeneration(map(seed,side));
  for(const lod of [2,1,0] as const){
   const items:Instance[]=[];
   for(const page of pages){
    const packet=await job.page({page,lod});expect(packet.issues).toEqual([]);items.push(...packet.instances);
   }
   const result=verify(items);
   expect(result.fronts.length).toBeGreaterThan(0);
   expect(items.some(i=>i.classId==="industrial")).toBe(true);
   if(ref)expect(result.manifest).toEqual(ref);else{
    ref=result.manifest;total+=result.fronts.length;
    for(const i of result.fronts)roles.add(i.params?.groundUse);
   }
  }
 }
 expect(total).toBeGreaterThan(2);
 expect([...roles].sort()).toEqual(["hospitality","retail"]);
},70_000);

it("does not add a workplace frontage where industry was explicitly withdrawn",async()=>{
 const job=openVectorGeneration(map(3,false,0)),packet=await job.page({page:p(7,-1),lod:2});
 expect(packet.issues).toEqual([]);
 expect(packet.instances.some(i=>i.id.includes(tag))).toBe(false);
 expect(packet.instances.some(i=>i.classId==="road")).toBe(true);
},16_000);

it("does not replace the old forecourt or leave a floating shell if the new native approach fails",async()=>{
 const {prepared,issues}=prepareMap(map(3,false));
 if(!prepared||issues.length)throw Error("Invalid signed frontage map");
 const flags={industrialCornerBanks:true as const,softDistricts:true as const,
  ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
  ...(prepared.landUseOverlap&&{landUseOverlap:prepared.landUseOverlap}),
  ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers})};
 const window=(map:VectorMap,bounds:Bounds)=>{const surface=surfaceFor(map);
  return {...flags,map,bounds,surface,reservations:caveReservations(map,surface)};};
 const surveyAt=(pt:XZ)=>{const page=owner(pt);return window(prepared.forPage(page),pageBounds(page));};
 const transitAt=(b:Bounds)=>window(prepared.featuresFor(b),b);
 const page=p(7,-1),{surface,...local}=surveyAt(pageBounds(page).min);
 const resolver=createResolver(routeProviders,{domain:"exterior"});
 const build=(resolve:Resolve)=>buildUrban({...local,page,lod:1,contextAt:prepared.contextAt,resolve,surveyAt,transitAt},surface);
 const good=await build(resolver);
 const first=good.instances.find(i=>i.id.includes(tag)&&i.classId==="commercial");
 if(!first)throw Error("No eligible previously vacant street frontage");
 const prefix=first.id.split(tag)[0]+tag;
 let denied=0;
 const after=await build(async req=>{
  if(req.id===prefix+"arrival"){
   ++denied;return {issue:{code:"unsupported",source:req.id,message:"Native approach unavailable."}};
  }
  return resolver(req);
 });
 expect(denied).toBe(1);
 expect(after.issues).toEqual([]);
 expect(after.instances.some(i=>i.id.startsWith(prefix))).toBe(false);
 const ids=(l:readonly Instance[])=>l.filter(i=>i.classId==="road").map(i=>i.id);
 expect(ids(after.instances)).toEqual(ids(good.instances));
},28_000);
