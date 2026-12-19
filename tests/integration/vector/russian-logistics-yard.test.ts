import { createResolver, openVectorGeneration, pageBounds,
  type Area, type Bounds, type Instance, type Line, type Lod, type Resolve, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- Inject a denied asset into the production survey.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Reuse the exact native signed owner rule.
import { owner } from "../../../asset-packs/generation/core/geometry";

const p = (x:number,z:number) => ({x,z});
const box = (w:number,s:number,e:number,n:number) => [p(w,s),p(e,s),p(e,n),p(w,n)];
const city:Area={id:"industry-city",kind:"area",role:"city",points:box(-680,-680,1320,680)};
const district:Area={id:"industry-east-bank",kind:"area",role:"district",points:box(742,-260,1250,266),
  context:{industry:.92,landUse:"industrial"}};
const main:Line={id:"industry-service-road",kind:"line",role:"road",width:12,points:[p(836,-250),p(836,250)]};
const lateral:Line={id:"district-lateral-service",kind:"line",role:"road",width:10,
 points:[p(836,143),p(1100,143),p(1100,236)]};
const watched=[p(8,-1),p(9,-1),p(7,1)];
const mark=":logistics-yard:";

/** @param side - Adds an actual second signed access street.
 * @param intensity - Effective authored intensity in the industrial belt.
 * @returns The same ordinary city builder inputs, not handcrafted example stock. */
const map=(side:boolean,intensity=.92):VectorMap=>({version:1,mode:"exterior",seed:1,
 context:{era:"modern",region:"russia",density:.65},
 features:[city,{...district,context:{...district.context,industry:intensity}},main,...(side?[lateral]:[])]});

/** @param at - Actor position and yaw. @param x - Local transverse metres.
 * @param z - Local forward metres. @returns Signed world point. */
function world(at:Instance,x:number,z:number):XZ {
 const c=Math.cos(at.yaw),s=Math.sin(at.yaw);
 return p(at.at.x+c*x+s*z,at.at.z-s*x+c*z);
}

/** @param n - Position buffer index. @param i - Native actor.
 * @param m - Indexed material mesh. @returns Actual world vertex. */
function v(n:number,i:Instance,m:Instance["meshes"][number]){
 return {...world(i,Number(m.positions[3*n]),Number(m.positions[3*n+2])),
   y:i.at.y+Number(m.positions[3*n+1])};
}

/** @param items - Installed shared page. @param at - Sample to interrogate.
 * @param parts - Optional exact named surfaces. @returns Highest upward
 * triangle under the sample, not a measured AABB or terrain guess. */
function contact(items:readonly Instance[],at:XZ,parts:RegExp){
 let h=-Infinity;
 for(const i of items)for(const m of i.meshes){
  const sections=m.surfaces?.length?m.surfaces:[{part:m.part,firstIndex:0,indexCount:m.indices.length}];
  for(const s of sections)if(parts.test(s.part))
   for(let k=s.firstIndex;k<s.firstIndex+s.indexCount;k+=3){
    const a=v(Number(m.indices[k]),i,m),b=v(Number(m.indices[k+1]),i,m),c=v(Number(m.indices[k+2]),i,m);
    const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z,det=ux*vz-uz*vx;
    if(det>=-1e-8)continue;
    const u=((at.x-a.x)*vz-(at.z-a.z)*vx)/det,w=(ux*(at.z-a.z)-uz*(at.x-a.x))/det;
    if(u>=-1e-6&&w>=-1e-6&&u+w<=1.000001)h=Math.max(h,a.y+u*(b.y-a.y)+w*(c.y-a.y));
   }
 }
 return h;
}

/** @param items - Native worker output for one signed owner.
 * @returns Stable complete approaches/freight functions, after verifying
 * both covered piles and staff/motor contact with actual indexed stock. */
function verify(items:readonly Instance[]){
 const approaches=items.filter(i=>i.id.endsWith(mark+"approach"));
 const roles=new Set<string>();
 for(const pad of approaches){
  const prefix=pad.id.split(mark)[0]+mark;
  const group=items.filter(i=>i.id.startsWith(prefix));
  const roofs=group.filter(i=>i.id.includes(":cover:"));
  const under=group.filter(i=>i.id.includes(":under-cover:"));
  const freight=roofs.find(i=>!i.id.endsWith(":crew"));
  if(!freight)throw Error("Missing weather bay "+pad.id);
  roles.add(freight.id.endsWith(":materials")?"materials":"plant-service");
  expect(roofs.length).toBe(2);expect(under.length).toBe(2);
  expect(under.map(i=>i.classId)).toEqual(freight.id.endsWith(":materials")?
    ["pipe-section","pipe-section"]:["service-cabinet","service-cabinet"]);
  for(const item of [...roofs,...under]){
   const foot=item.meshes.flatMap(m=>Array.from(m.indices,n=>v(n,item,m)));
   const bottom=Math.min(...foot.map(w=>w.y));
   expect(Math.abs(bottom-(pad.at.y+.23))).toBeLessThan(.003);
   for(const w of foot.filter(w=>w.y-bottom<.001)){
    if(Math.abs(contact([pad],w,/^(service-bay|staff-walk)$/)-w.y)>.003)
      throw Error("Unsupported indexed logistics geometry: "+item.id);
   }
  }
  const sx=Number(pad.params?.staffX),depth=Number(pad.params?.depth),near=Number(pad.params?.staffStart);
  expect(Math.abs(sx)).toBeGreaterThan(5.16);
  for(const z of [near+.08,(near+depth/2)/2,depth/2-.08])
    expect(Math.abs(contact([pad],world(pad,sx,z),/^staff-walk$/)-(pad.at.y+.23))).toBeLessThan(.003);
  // The mouth is physically present even if rendered paint or stock fails.
  const roads=items.filter(i=>i.classId==="road");
  for(const dx of [-1.30,0,1.30]){
   const approach=contact([pad],world(pad,dx,depth/2-.025),/^service-lane$/);
   const street=contact(roads,world(pad,dx,depth/2+.025),/\.drive-ramp$/);
   expect(Math.abs(approach-(pad.at.y+.23))).toBeLessThan(.003);
   expect(Math.abs(street-approach)).toBeLessThan(.030);
  }
 }
 return {approaches,roles};
}

it("recovers multiple vacant industrial frontages in two street layouts at every LOD",async()=>{
 let signature:string[]|undefined;
 for(const side of [false,true]){
  const job=openVectorGeneration(map(side));
  let first:string[]|undefined;
  for(const lod of [2,1,0] as const satisfies readonly Lod[]){
   const names:string[]=[],roles=new Set<string>();
   for(const page of watched){
    const frame=await job.page({page,lod});expect(frame.issues).toEqual([]);
    const site=verify(frame.instances);names.push(...site.approaches.map(i=>i.id));
    for(const kind of site.roles)roles.add(kind);
   }
   expect(names.length).toBeGreaterThan(2);
   expect([...roles].sort()).toEqual(["materials","plant-service"]);
   if(first)expect(names).toEqual(first);else first=names;
  }
  if(signature)expect(first).not.toEqual(signature);else signature=first;
 }
},65_000);

it("treats explicit zero industry as a withdrawal without removing the drawn road",async()=>{
 const job=openVectorGeneration(map(true,0));
 const out=await job.page({page:p(8,-1),lod:2});
 expect(out.issues).toEqual([]);
 expect(out.instances.some(i=>i.id.includes(mark))).toBe(false);
 expect(out.instances.some(i=>i.classId==="road")).toBe(true);
},15_000);

it("publishes no roof, cargo, or curb cut for an unfilled logistics offer",async()=>{
 const {prepared,issues}=prepareMap(map(true));
 if(!prepared||issues.length)throw Error("Invalid signed logistics test map");
 const flags={industrialCornerBanks:true as const,softDistricts:true as const,
  ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
  ...(prepared.landUseOverlap&&{landUseOverlap:prepared.landUseOverlap}),
  ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers})};
 const window=(map:VectorMap,bounds:Bounds)=>{const surface=surfaceFor(map);
  return {...flags,map,bounds,surface,reservations:caveReservations(map,surface)};};
 const surveyAt=(pt:XZ)=>{const page=owner(pt);return window(prepared.forPage(page),pageBounds(page));};
 const transitAt=(b:Bounds)=>window(prepared.featuresFor(b),b);
 const page=p(8,-1),{surface,...local}=surveyAt(pageBounds(page).min);
 const resolver=createResolver(routeProviders,{domain:"exterior"});
 const build=(resolve:Resolve)=>buildUrban({...local,page,lod:1,contextAt:prepared.contextAt,resolve,surveyAt,transitAt},surface);
 const normal=await build(resolver), admitted=verify(normal.instances);
 expect(admitted.approaches.length).toBeGreaterThan(1);
 const first=admitted.approaches[0];if(!first)throw Error("Missing control actor");
 const prefix=first.id.split(mark)[0]+mark;
 let denied=0;
 const partial=await build(async req=>{
  if(req.id===prefix+"under-cover:1"){
    ++denied;
    return {issue:{code:"unsupported",source:req.id,message:"Fixture unavailable in this scenario."}};
  }
  return resolver(req);
 });
 expect(denied).toBe(1);
 expect(partial.issues).toEqual([]);
 expect(partial.instances.some(i=>i.id.startsWith(prefix))).toBe(false);
 const roads=partial.instances.filter(i=>i.classId==="road");
 expect(Number.isFinite(contact(roads,world(first,0,Number(first.params?.depth)/2+.025),/\.drive-ramp$/))).toBe(false);
 expect(verify(partial.instances).approaches.length).toBe(admitted.approaches.length-1);
},30_000);
