import { createResolver, openVectorGeneration, pageBounds,
  type Area, type Bounds, type Instance, type Line, type Lod, type Resolve, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- The injection needs the same signed owner and land grants.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Same signed page owners used in the native survey.
import { owner } from "../../../asset-packs/generation/core/geometry";

const p=(x:number,z:number)=>({x,z});
const box=(a:number,b:number,c:number,d:number)=>[p(a,b),p(c,b),p(c,d),p(a,d)];
const city:Area={id:"industry-city",kind:"area",role:"city",points:box(-680,-680,1320,680)};
const belt:Area={id:"industry-east-bank",kind:"area",role:"district",points:box(742,-260,1250,266),
  context:{industry:.92,landUse:"industrial"}};
const road:Line={id:"industry-service-road",kind:"line",role:"road",width:12,points:[p(836,-250),p(836,250)]};
const side:Line={id:"district-lateral-service",kind:"line",role:"road",width:10,
  points:[p(836,143),p(1100,143),p(1100,236)]};
const key=":compact-workyard:outfit:";
const owners=[p(6,0),p(7,-2),p(7,-1),p(7,0),p(7,1),p(8,0)];

/** @param frontage - Adds a secondary factory-bound street, not a seeded preset.
 * @param industry - The authored intensity on the same district.
 * @returns One ordinary city contour with a signed district and access. */
const map=(frontage:boolean,industry=.92):VectorMap=>({version:1,mode:"exterior",seed:1,
  context:{era:"modern",region:"russia",density:.65},
  features:[city,{...belt,context:{...belt.context,industry}},road,...(frontage?[side]:[])]});

/** @param job - Existing generation session. @param lod - Native stock tier.
 * @param pages - Signed owners; the site and its neighbours are never merged in the engine.
 * @returns Projected actors with no unreported rejection. */
async function sample(job:ReturnType<typeof openVectorGeneration>,lod:Lod,pages:readonly XZ[]=owners) {
  const items:Instance[]=[];
  for(const page of pages) {
    const out=await job.page({page,lod});
    expect(out.issues).toEqual([]);
    items.push(...out.instances);
  }
  return items;
}

/** @param item - The native actor. @param mesh - An indexed piece of it.
 * @param n - Its position index. @returns Absolute world metres. */
function vertex(item:Instance,mesh:Instance["meshes"][number],n:number) {
  const x=Number(mesh.positions[n*3]),z=Number(mesh.positions[n*3+2]);
  const c=Math.cos(item.yaw),s=Math.sin(item.yaw);
  return {x:item.at.x+c*x+s*z,y:item.at.y+Number(mesh.positions[n*3+1]),z:item.at.z-s*x+c*z};
}

/** @param pad - Original service pavement. @param at - An actual bearing point of equipment.
 * @returns Highest upward bay contact in world metres, not a ground-plane guess. */
function bears(pad:Instance,at:XZ){
  let h=-Infinity;
  for(const mesh of pad.meshes.filter(m=>m.material==="service-bay"))
    for(let i=0;i<mesh.indices.length;i+=3){
      const a=vertex(pad,mesh,Number(mesh.indices[i])),b=vertex(pad,mesh,Number(mesh.indices[i+1])),
        c=vertex(pad,mesh,Number(mesh.indices[i+2]));
      const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z;
      const det=ux*vz-uz*vx;
      if(det>=-1e-8)continue;
      const u=((at.x-a.x)*vz-(at.z-a.z)*vx)/det,v=(ux*(at.z-a.z)-uz*(at.x-a.x))/det;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)h=Math.max(h,a.y+u*(b.y-a.y)+v*(c.y-a.y));
    }
  return h;
}

/** @param found - Native occurrences on the sampled owners.
 * @returns Distinct equipped workyards, after examining actual support and fence positions. */
function outfitted(found:readonly Instance[]) {
  const starts=new Set(found.filter(i=>i.id.includes(key)).map(i=>i.id.split(key)[0]!));
  const result=new Map<string,number>();
  let enclosed=0;
  for(const prefix of starts){
    const pad=found.find(i=>i.id===prefix+":compact-workyard:approach");
    const shop=found.find(i=>i.id.startsWith(prefix+":compact-workyard:")&&i.classId==="industrial");
    if(!pad||!shop)throw Error("Orphan workyard fit "+prefix);
    const stock=found.filter(i=>i.id.startsWith(prefix+key)&&i.classId!=="fence");
    const fence=found.filter(i=>i.id.startsWith(prefix+key)&&i.classId==="fence");
    expect(stock.map(i=>i.classId).sort()).toEqual(shop.params?.purpose==="warehouse"
      ? ["pipe-section","pipe-section"] : ["condenser","service-cabinet"]);
    const c=Math.cos(pad.yaw),s=Math.sin(pad.yaw);
    const xAt=(a:XZ)=>(a.x-pad.at.x)*c-(a.z-pad.at.z)*s;
    for(const item of stock){
      const vertices=item.meshes.flatMap(m=>Array.from(m.indices,n=>vertex(item,m,n)));
      const floor=Math.min(...vertices.map(a=>a.y)),heel=vertices.filter(a=>a.y-floor<.002);
      expect(heel.length).toBeGreaterThan(4);
      expect(Math.min(...vertices.map(a=>Math.abs(xAt(a))))).toBeGreaterThan(6);
      for(const at of heel)if(Math.abs(bears(pad,at)-at.y)>.003)throw Error("Floating service stock "+item.id);
    }
    if(fence.length){
      expect(fence.some(i=>i.id.includes(":back:"))).toBe(true);
      const heads=fence.filter(i=>i.id.includes("-head-"));
      expect(heads.length).toBe(2);
      for(const i of heads){
        const local=i.meshes.flatMap(m=>Array.from(m.indices,n=>xAt(vertex(i,m,n))));
        expect(Math.min(...local.map(Math.abs))).toBeGreaterThan(3.52);
      }
      enclosed++;
    }
    const purpose=String(shop.params?.purpose);
    result.set(purpose,(result.get(purpose)??0)+1);
  }
  return {result,enclosed};
}

it("outfits multiple small warehouses and workshops around a city thermal site without occupying the drive",async()=>{
  for(const frontage of [false,true]){
    const job=openVectorGeneration(map(frontage));
    for(const lod of [2,1,0] as const){
      const items=await sample(job,lod);
      expect(items.some(i=>i.classId==="thermal")).toBe(true);
      const {result,enclosed}=outfitted(items);
      expect(result.get("warehouse")??0).toBeGreaterThan(1);
      expect(result.get("workshop")??0).toBeGreaterThan(0);
      expect(enclosed).toBeGreaterThan(1);
    }
  }
},50_000);

it("does not furnish a disabled industrial district or add permanent furniture across its public road",async()=>{
  const items=await sample(openVectorGeneration(map(true,0)),2,[p(7,-1),p(7,0)]);
  expect(items.some(i=>i.id.includes(key))).toBe(false);
  expect(items.some(i=>i.classId==="road")).toBe(true);
},20_000);

it("keeps the actual warehouse and signed approach when one optional load fails to resolve",async()=>{
  const {prepared,issues}=prepareMap(map(false));
  if(!prepared||issues.length)throw Error("Invalid signed factory district");
  const constraints={industrialCornerBanks:true as const,softDistricts:true as const,
    ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
    ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers}),
    ...(prepared.landUseOverlap&&{landUseOverlap:prepared.landUseOverlap}),
    ...(prepared.quietDensityCovers&&{quietDensityCovers:prepared.quietDensityCovers})};
  const window=(map:VectorMap,bounds:Bounds)=>{
    const surface=surfaceFor(map);
    return {...constraints,map,bounds,surface,reservations:caveReservations(map,surface)};
  };
  const surveyAt=(point:XZ)=>{
    const page=owner(point);
    return window(prepared.forPage(page),pageBounds(page));
  };
  const transitAt=(bounds:Bounds)=>window(prepared.featuresFor(bounds),bounds);
  const actual=createResolver(routeProviders,{domain:"exterior"});
  const build=(page:XZ,resolve:Resolve)=>{
    const {surface,...local}=surveyAt(pageBounds(page).min);
    return buildUrban({...local,page,lod:1,contextAt:prepared.contextAt,resolve,surveyAt,transitAt},surface);
  };
  // Find the nearest live warehouse rather than depending on one pixel owner.
  const job=openVectorGeneration(map(false));
  let site:{page:XZ;piece:Instance}|undefined;
  for(const page of owners){
    const out=await job.page({page,lod:1});
    const piece=out.instances.find(i=>i.id.includes(key)&&i.classId==="pipe-section");
    if(piece){site={page,piece};break;}
  }
  if(!site)throw Error("No indexed compact warehouse to exercise native rejection");
  const {page,piece}=site;
  expect((await build(page,actual)).instances.some(i=>i.id===piece.id)).toBe(true);
  let refused=0;
  const after=await build(page,async request=>{
    if(request.id!==piece.id)return actual(request);
    ++refused;
    return {issue:{code:"unsupported",source:request.id,message:"Optional stock intentionally refused."}};
  });
  const prefix=piece.id.split(key)[0]!;
  expect(refused).toBe(1);
  expect(after.issues).toEqual([]);
  expect(after.instances.some(i=>i.id===prefix+":compact-workyard:warehouse")).toBe(true);
  expect(after.instances.some(i=>i.id===prefix+":compact-workyard:approach")).toBe(true);
  expect(after.instances.some(i=>i.id.startsWith(prefix+key))).toBe(false);
},30_000);
