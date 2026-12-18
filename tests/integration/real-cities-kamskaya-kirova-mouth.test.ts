import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaKirova,kamskayaKirovaEvidence as v} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-kirova-mouth";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
const area=(a:number[],b:number[],c:number[])=>((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
const inside=([a,b,c]:number[][],p:number[])=>{
 const total=Math.abs(area(a!,b!,c!)),u=[area(a!,b!,p),area(b!,c!,p),area(c!,a!,p)];
 return total>1e-8&&(u.every(n=>n/total>=-.00001)||u.every(n=>n/total<=.00001));
};
describe("observed public Kirova near southwest Kamskaya",()=>{
 it("binds two legs of the same official road and physically closes only the known page seam",()=>{
  expect(v.paths.map(p=>[p.tile,p.row,p.id,p.lengthM])).toEqual([["15/21490/9901",72,"11853992",73.792],["15/21490/9902",148,"11853992",19.206]]);
  expect(v.paths[0]!.axis[0]).toEqual(v.connections.seamA);
  expect(v.paths[1]!.axis.at(-1)).toEqual(v.connections.seamB);
  expect(v.paths[1]!.axis[0]).toEqual(v.connections.lastVisibleSourcePoint);
  expect(v.connections.seamGapM).toBeCloseTo(.039671,6);
  expect(v.observations).toMatchObject({nextJunction:"not-confirmed-not-built",streetLabel:"7170"});
  const [x,n]=v.connections.seamA,[X,N]=v.connections.seamB;
  const ts=Object.values(v.cells).flat();
  expect(x).toBe(X);
  for(let i=1;i<20;i++)expect(ts.some(t=>inside(t,[x!,n!+(N!-n!)*i/20]))).toBe(true);
  expect(v.connections.existingPavementOverlapM2).toBeCloseTo(25.714,3);
  expect(v.connections.buildingsTrimM2).toBe(0);
 });
 it("keeps the original source length and signed pavement in its one actual playable cell",()=>{
  expect(Object.keys(v.cells)).toEqual(["x0-z6"]);
  const ts=Object.values(v.cells).flat();
  expect(ts).toHaveLength(12);
  expect(ts.reduce((s,[a,b,c])=>s+Math.abs(area(a!,b!,c!)),0)).toBeCloseTo(v.roadAreaM2,1);
  expect(northwestPublicBranchesBounds["x0-z6"]).toBeDefined();
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),direct=new Survey(lod);
   drawNorthwestPublicBranches(s,"x0-z6");
   expect(drawKamskayaKirova(direct,"x0-z6")).toBe(12);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).filter(q=>q.part.includes("kirova-public-mouth")).map(q=>q.part)).toEqual(["kondratovo.kamskaya.kirova-public-mouth.x0-z6"]);
  }
 });
 it("keeps twelve distinct whole archive owners, including two-page clips and unknown heights",()=>{
  const owners=Object.entries(v.groups);
  expect(owners).toHaveLength(12);
  expect(owners.reduce((n,[,g])=>n+g.source.length,0)).toBe(15);
  expect(owners.filter(([,g])=>!g.walls.length&&g.plans.length)).toHaveLength(5);
  for(const [id,g] of owners){
   expect(v.sharedOwnersExcluded).not.toContain(id);
   expect(northwestHousing[id]).toEqual(g);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
  }
  expect(v.groups["1580453204"].source).toEqual([["15/21490/9901",1262,"1580453204",6],["15/21490/9902",1433,"1580453204",6]]);
 });
});
