import type { Area, Feature, Instance, Line, Lod, Page, VectorMap } from "@scenurgy/generation-pack";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";

const compoundPage = { x: 7, z: 0 };
const streetPage = { x: 6, z: 0 };
const point = (x: number, z: number) => ({x,z});
const ring = (a: number,b: number,c: number,d: number) =>
  [point(a,b),point(c,b),point(c,d),point(a,d)];
const siteId = "industry-east-bank", roadId = "industry-service-road";
const city: Area = {id:"industry-city",kind:"area",role:"city",points:ring(-680,-680,680,680)};
const district: Area = {id:siteId,kind:"area",role:"district",points:ring(828,-187,1128,193),
  context:{industry:.92,landUse:"industrial"}};
const road: Line = {id:roadId,kind:"line",role:"road",width:12,
  points:[point(836,-220),point(836,220)]};

/** @param seed - Deterministic editorial seed, not used as a placement rule.
 * @param features - Unmodified user drawing or a single counterexample.
 * @returns One ordinary exterior document using world metres. */
const drawing = (seed:number,features:readonly Feature[]=[city,district,road]): VectorMap =>
  ({version:1,mode:"exterior",seed,context:{era:"modern",region:"russia",density:.65},features});

type V = readonly [number,number,number];
type Face = readonly [V,V,V,number];
/** @param item - Actual projected actor, never the sizing recipe.
 * @param keep - The physical stock surfaces. Markings cannot support tyres.
 * @param maxHeight - Optional ceiling for support below raised street accessories.
 * @returns Upward-facing triangles in world XZ with elevations in metres. */
function faces(item:Instance,keep:(part:string)=>boolean, maxHeight=Infinity) {
  const result:Face[]=[];
  const c=Math.cos(item.yaw),s=Math.sin(item.yaw);
  for(const mesh of item.meshes)for(const range of mesh.surfaces??[]){
    if(!keep(range.part))continue;
    const at=(i:number):V=>{
      const k=3*Number(mesh.indices[i]),x=Number(mesh.positions[k]),z=Number(mesh.positions[k+2]);
      return [item.at.x+x*c+z*s,item.at.z+z*c-x*s,item.at.y+Number(mesh.positions[k+1])];
    };
    for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i+=3){
      const a=at(i),b=at(i+1),d=at(i+2);
      const det=(b[0]-a[0])*(d[1]-a[1])-(d[0]-a[0])*(b[1]-a[1]);
      if(det<-.00000001&&Math.max(a[2],b[2],d[2])<=maxHeight)result.push([a,b,d,det]);
    }
  }
  return result;
}

/** @param stock - World-space support triangles.
 * @param x - World east in metres. @param z - World north in metres.
 * @returns The highest upward face or negative infinity for a gap. */
function support(stock: readonly Face[], x:number,z:number) {
  return stock.reduce((h,[a,b,d,det])=>{
    const u=((x-a[0])*(d[1]-a[1])-(d[0]-a[0])*(z-a[1]))/det;
    const v=((b[0]-a[0])*(z-a[1])-(x-a[0])*(b[1]-a[1]))/det;
    return u>=-1e-6&&v>=-1e-6&&u+v<=1.000001
      ? Math.max(h,a[2]+u*(b[2]-a[2])+v*(d[2]-a[2])) : h;
  },-Infinity);
}

/** @param instance - Signed road actor.
 * @returns Count of genuinely lowered native kerb surface groups. */
function cuts(instance:Instance) {
  return instance.meshes.flatMap(m=>m.surfaces?.filter(r=>r.part.endsWith(".drive-ramp"))??[]).length;
}

/** @param body - Native compound with both gate leaves mounted.
 * @returns Height-independent side clearance of the leaves at this gate in
 * world north metres. This detects a closed swing gate even if paving is intact. */
function gateLeaves(body:Instance) {
  const bounds = new Map<string,{low:number;high:number}>();
  const c=Math.cos(body.yaw),s=Math.sin(body.yaw);
  for(const mesh of body.meshes)for(const range of mesh.surfaces??[]){
    const match=/^(yard\.gate\.[lr]|gate-?1)\./.exec(range.part);
    if(!match?.[1])continue;
    const bank=bounds.get(match[1])??{low:Infinity,high:-Infinity};
    for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++){
      const k=3*Number(mesh.indices[i]);
      const z=body.at.z+c*Number(mesh.positions[k+2])-s*Number(mesh.positions[k]);
      bank.low=Math.min(bank.low,z);bank.high=Math.max(bank.high,z);
    }
    bounds.set(match[1],bank);
  }
  return [...bounds.values()].sort((a,b)=>a.low-b.low);
}

it("resolves Russian thermal and refinery gates to an authored road on separate owners at every tier",async()=>{
  for(const [seed,programme] of [[1,"thermal"],[2,"refinery"]] as const){
    const session=openVectorGeneration(drawing(seed));
    for(const lod of [2,1,0] as const){
      // Start on the road: its visible cut must not depend on first opening
      // the chunk that owns the outer compound and its paving.
      const street=await session.page({page:streetPage,lod});
      const campus=await session.page({page:compoundPage,lod});
      expect(street.issues).toEqual([]);expect(campus.issues).toEqual([]);
      const built=campus.instances.find(i=>i.classId===programme&&i.source===siteId);
      const join=campus.instances.find(i=>i.params?.industrialApproach);
      const lane=street.instances.find(i=>i.source===roadId&&i.classId==="road");
      if(!built||!join||!lane)throw Error("Missing production compound, paved gate or native public road");
      expect(street.dependencies).toContainEqual(compoundPage);
      expect(lane.at.x).toBe(836);
      expect(cuts(lane)).toBe(1);
      const leaves=gateLeaves(built);
      expect(leaves).toHaveLength(2);
      expect(leaves[0]?.high).toBeLessThan(1.11);
      expect(leaves[1]?.low).toBeGreaterThan(4.89);
      if(programme==="thermal"&&lod!==2)expect(built.outlets?.length??0).toBeGreaterThan(1);
      if(programme==="refinery")expect(built.outlets).toBeUndefined();
      const stock=[
        ...faces(lane,s=>!s.includes(".stripe.")&&!s.includes(".paint"),5.4),
        ...faces(join,s=>s.endsWith(".walk")),
        ...faces(built,s=>s==="yard.paving"||s==="yard.road"),
      ];
      let jump=0;
      for(const z of [1.73,2.1,3,3.9,4.27]){
        let previous:number|undefined;
        for(let i=0;i<=340;i++){
          const y=support(stock,837+i*.05,z);
          if(!Number.isFinite(y))throw Error("No running surface at tyre probe "+String(i)+"/"+String(z));
          if(previous!==undefined)jump=Math.max(jump,Math.abs(y-previous));
          previous=y;
        }
      }
      expect(jump).toBeLessThan(.008);
    }
  }
},42_000);

it("uses a sufficiently buffered work district inside a city, without reclassifying the entire city",async()=>{
  const inner=drawing(1,[{...city,points:ring(-680,-680,1320,680)},
    {...district,points:ring(742,-260,1250,266)},{...road,points:[point(836,-250),point(836,250)]}]);
  const result=await openVectorGeneration(inner).page({page:compoundPage,lod:2});
  expect(result.issues).toEqual([]);
  expect(result.instances.some(i=>i.source===siteId&&i.classId==="thermal")).toBe(true);
},20_000);

it("retains a drawn pin, wet ground and narrow service entitlement without leaving orphan driveway cuts",async()=>{
  const cases: ReadonlyArray<readonly [readonly Feature[],boolean]> = [
    [[city,{...district,context:{...district.context,industry:0}},road],false],
    [[city,district,road,{id:"kept-authored-furniture",kind:"point",role:"object",
      at:point(905,16),need:{classId:"bench"}}],true],
    [[city,district,road,{id:"retained-plant-pond",kind:"area",role:"lake",points:ring(845,-3,855,10)}],false],
    [[city,district,road,{id:"retained-service-strip",kind:"area",role:"context",
      points:ring(892,-66,894,68),context:{landUse:"service"},priority:10}],false],
  ];
  const lod:Lod=2, own=(page:Page)=>({page,lod});
  for(const [features,pin] of cases){
    const session=openVectorGeneration(drawing(2,features));
    const a=await session.page(own(compoundPage)), b=await session.page(own(streetPage));
    expect([...a.issues,...b.issues]).toEqual([]);
    expect(a.instances.some(i=>i.classId==="thermal"||i.classId==="refinery"||i.params?.industrialApproach)).toBe(false);
    expect(a.instances.some(i=>i.source==="kept-authored-furniture")).toBe(pin);
    const lane=b.instances.find(i=>i.source===roadId&&i.classId==="road");
    if(!lane)throw Error("Rejecting an optional compound removed the authored collector");
    expect(cuts(lane)).toBe(0);
  }
},36_000);
