import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaSidewalk,kamskayaSidewalkEvidence as ev,kamskayaHouseFrontEvidence as homes} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-sidewalk";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {westKamskayaCrossingEvidence as crossing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-crossings";
const area=(a:number[],b:number[],c:number[])=>((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
const inside=([a,b,c]:number[][],p:number[])=>{
 const total=Math.abs(area(a!,b!,c!)),u=[area(a!,b!,p),area(b!,c!,p),area(c!,a!,p)];
 return total>1e-8&&(u.every(n=>n/total>=-.00001)||u.every(n=>n/total<=.00001));
};
const layers=Object.values(ev.cells).flat();
const newWalk=layers.filter(q=>q.kind==="walk").flatMap(q=>q.triangles);
const oldWalk=Object.values(crossing.cells).flat().filter(q=>q.kind==="walk").flatMap(q=>q.triangles);
describe("western Kamskaya observed public sidewalk",()=>{
 it("binds the signed visible sidewalk and the two different exact lawn strips",()=>{
  expect([ev.source.tile,ev.walk.id,ev.walk.row,ev.walk.lengthM]).toEqual(["15/21490/9901","18380984",82,127.285]);
  expect(ev.walk.axis).toEqual([[19.689,735.413],[25.084,727.796],[32.066,716.332],[54.599,666.825],[69.198,618.864]]);
  expect(ev.grass.map(g=>[g.row,g.id,g.drawnM2])).toEqual([[2,"2261436",36.254],[3,"1099670",38.145]]);
  expect(new Set(ev.observed).size).toBe(4);
  expect(layers.flatMap(q=>q.triangles)).toHaveLength(37);
 });
 it("joins the older crossing approach without coplanar overlap or walking over the new lawns",()=>{
  expect(ev.joinTo85).toEqual({id:"5975473",axisGapM:.039158,sameSurfaceOverlapRemovedM2:.891});
  const lawn=layers.filter(q=>q.kind==="lawn").flatMap(q=>q.triangles);
  const mid=(t:number[][])=>[0,1].map(k=>t.reduce((a,p)=>a+p[k]!,0)/3);
  for(const t of newWalk)expect([...oldWalk,...lawn].some(p=>inside(p,mid(t)))).toBe(false);
  for(const t of lawn)expect([...oldWalk,...newWalk].some(p=>inside(p,mid(t)))).toBe(false);
  const A=crossing.approach.paths[0]!.axis[0]!,B=newWalk.flat().find(q=>Math.hypot(q[0]!-A[0]!,q[1]!-A[1]!)<.9);
  expect(B).toBeDefined();
  const total=[...newWalk,...oldWalk];
  for(let i=1;i<20;i++)expect(total.some(t=>inside(t,[A[0]!+(B![0]!-A[0]!)*i/20,A[1]!+(B![1]!-A[1]!)*i/20]))).toBe(true);
 });
 it("is independently delivered to only the two actual source cells at every detailed LOD",()=>{
  expect(Object.keys(ev.cells)).toEqual(["x0-z6","x0-z7"]);
  for(const lod of ["near","mid","far"] as const)for(const [cell,parts] of Object.entries(ev.cells)){
   const d=new Survey(lod),direct=new Survey(lod);
   const id=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).filter(q=>q.part.includes("observed-sidewalk")).map(q=>q.part);
   expect(northwestPublicBranchesBounds[cell]).toBeDefined();
   const extension=(homes.cells as Readonly<Record<string,typeof parts>>)[cell]??[];
   expect(drawKamskayaSidewalk(direct,cell)).toBe([...parts,...extension].reduce((n,q)=>n+q.triangles.length,0));
   drawNorthwestPublicBranches(d,cell);
   expect(id(d)).toEqual(id(direct));
  }
 });
});
