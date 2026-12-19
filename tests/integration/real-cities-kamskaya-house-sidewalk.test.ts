import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaSidewalk,kamskayaHouseFrontEvidence as ev,kamskayaSidewalkEvidence as north} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-sidewalk";
import {kamskayaKirovaEvidence as kirova} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-kirova-mouth";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";

const layer=(r:Record<string,readonly {kind:string;triangles:number[][][]}[]>,kind:string)=>Object.values(r).flat().filter(q=>q.kind===kind).flatMap(q=>q.triangles);
const det=(a:number[],b:number[],c:number[])=>((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
const centroid=(t:number[][])=>[0,1].map(k=>t.reduce((s,p)=>s+p[k]!,0)/3);
const inside=([a,b,c]:number[][],p:number[],eps=0.00006)=>{
 const A=Math.abs(det(a!,b!,c!)),v=[det(a!,b!,p),det(b!,c!,p),det(c!,a!,p)];
 return A>1e-8&&(v.every(n=>n>=-eps)||v.every(n=>n<=eps));
};
const currentWalk=layer(ev.cells,"walk"),olderWalk=layer(north.cells,"walk"),road=Object.values(kirova.cells).flat(),grass=layer(ev.cells,"lawn");
const area=(ts:number[][][])=>ts.reduce((n,t)=>n+Math.abs(det(t[0]!,t[1]!,t[2]!)),0);
describe("Kamskaya registered sidewalk continuation near the two walk-ups",()=>{
 it("continues the same native way through both tiles, not around an invented crossing or into the hidden branch",()=>{
  expect(ev.sources.map(s=>[s.tile,s.row,s.id])).toEqual([["15/21490/9901",82,"18380984"],["15/21490/9902",166,"18380984"]]);
  expect(ev.axis[0]).toEqual(north.walk.axis.at(-1));
  expect(ev.axis.at(-1)).toEqual([111.451,476.604]);
  expect(ev.lengthM).toBe(150.203);expect(ev.tileCapGapM).toBe(.039671);
  expect(ev.road).toEqual({sourceId:"11853992",sharedExistingAsphaltM2:8.774});
  expect(ev.unmodeled.map(v=>v.id)).toEqual(["9629903","14223168"]);
  expect(new Set(ev.observed).size).toBe(7);
 });
 it("covers the exact whole axis through cell edges and overlaps neither older hard surfaces nor the new lawn",()=>{
  expect(area(currentWalk)).toBeCloseTo(ev.surfaceM2,1);
  expect(area(grass)).toBeCloseTo(ev.ground.drawnM2,0);
  for(const t of currentWalk)expect([...olderWalk,...grass,...road].some(q=>inside(q,centroid(t)))).toBe(false);
  for(const t of grass)expect([...currentWalk,...road].some(q=>inside(q,centroid(t)))).toBe(false);
  const total=[...currentWalk,...olderWalk,...road];
  for(let i=1;i<ev.axis.length;i++){
   const a=ev.axis[i-1]!,b=ev.axis[i]!;
   for(let j=1;j<50;j++)expect(total.some(q=>inside(q,[a[0]!+(b[0]!-a[0]!)*j/50,a[1]!+(b[1]!-a[1]!)*j/50],.005))).toBe(true);
  }
  expect(road.some(t=>inside(t,ev.axis[1]!))).toBe(true);
 });
 it("renders through actual detailed public cells without crossing paint or raising the asphalt",()=>{
  for(const [cell,parts] of Object.entries(ev.cells))for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod),direct=new Survey(lod);
   expect(northwestPublicBranchesBounds[cell]).toBeDefined();
   const ranges=(q:Survey)=>q.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes("observed-sidewalk.house-front"));
   drawKamskayaSidewalk(direct,cell);drawNorthwestPublicBranches(d,cell);
   expect(ranges(direct).map(q=>q.part)).toEqual(ranges(d).map(q=>q.part));
   expect(ranges(d).reduce((n,q)=>n+q.indexCount/3,0)).toBe(parts.reduce((n,q)=>n+q.triangles.length,0));
   for(const m of direct.model().meshes)for(const r of (m.surfaces??[]).filter(s=>s.part.includes("observed-sidewalk.house-front"))){
    const y=r.part.includes(".18380984.")?.029:.018;
    for(const i of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount))expect(m.positions[i*3+1]).toBeCloseTo(y,5);
   }
  }
 });
});