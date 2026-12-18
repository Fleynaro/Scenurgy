import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaWestCourt,kamskayaWestCourtEvidence as d,kamskayaWestCourtBounds,kamskayaWestCourtBushKnots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-2292009-west-approach";
import {drawKamskayaSilverPipe,kamskayaSilverPipeObservation as p} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-2292009-west-approach/portal";
import {drawKamskayaBrickWalkUp,observedKamskayaBrickWalkUp as h} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-2292009-west-approach/housing-105866823";
import {drawNorthwestHousing,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";

const getParts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const distance=(q:readonly number[],a:readonly number[],b:readonly number[])=>Math.abs((b[0]!-a[0]!)*(q[1]!-a[1]!)-(b[1]!-a[1]!)*(q[0]!-a[0]!))/Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);
const cross=(a:readonly number[],b:readonly number[],c:readonly number[])=>((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
const typed=(s:Survey,part:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.includes(part)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));

describe("short observed public west approach off southern Kamskaya",()=>{
 it("ties exactly into the signed road, does not re-emit the rest of the private/unknown arc, or recoat the main asphalt",()=>{
  const q=d.paths[0]!;
  expect([q.row,q.id,q.mainRoad,q.junction]).toEqual([146,"2292009","13565979",[197.742,342.88]]);
  expect(q.axis).toEqual([[169.854,329.262],[185.088,338.149],[197.742,342.88]]);
  expect(q.lengthM).toBeCloseTo(31.146,3);
  expect(q.sourceLengthM-q.lengthM).toBeGreaterThan(300);
  expect(q.pavementM2).toBeCloseTo(112.962,3);
  expect(q.maskRemovedM2).toBeCloseTo(17.852,3);
  const tris=Object.values(d.cells).flat().filter(f=>f.id==="2292009").flatMap(f=>f.triangles);
  expect(tris.reduce((n,t)=>n+Math.abs(cross(t[0]!,t[1]!,t[2]!)),0)).toBeCloseTo(q.pavementM2,1);
  expect(d.green.map(g=>g.id)).toEqual(Object.keys(kamskayaWestCourtBushKnots));
  expect(d.green.reduce((n,g)=>n+g.areaM2,0)).toBeCloseTo(648.882,3);
 });
 it("keeps all upright pipe supports outside the mapped driveway, with a continuous raised double run",()=>{
  const q=d.paths[0]!,a=q.axis[1]!,b=q.axis[2]!;
  for(const s of p.shoulders)expect(distance(s,a,b)).toBeGreaterThan(q.widthM/2+.50);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);drawKamskayaSilverPipe(s);
   const full=typed(s,".shell");
   expect(Math.min(...full.map(v=>v[1]))).toBeGreaterThan(.4);
   expect(Math.max(...full.map(v=>v[1]))).toBeGreaterThan(4.09);
   expect(Math.max(...full.map(v=>v[1]))).toBeLessThan(4.2);
   expect(getParts(s).filter(q=>q.part.endsWith(".shell0")||q.part.endsWith(".shell1"))).toHaveLength(2);
   const legs=typed(s,".upright");
   expect(Math.min(...legs.map(v=>distance([v[0],v[2]],a,b)))).toBeGreaterThan(q.widthM/2+.35);
  }
 });
 it("streams both physical cells and strips utilities/planting out of the distant overview",()=>{
  for(const cell of ["x1-z3","x2-z3"]){
   const s=new Survey("near");drawNorthwestPublicBranches(s,cell);
   expect(kamskayaWestCourtBounds[cell]).toBeDefined();
   expect(getParts(s).some(p=>p.part.startsWith("kondratovo.kamskaya.west-court.2292009."))).toBe(true);
   expect(getParts(s).some(p=>p.part.includes(".west-approach-pipe."))).toBe(cell===p.owner);
  }
  const o=new Survey("far");drawKamskayaWestCourt(o,undefined,true);
  expect(getParts(o).map(q=>q.part).sort()).toEqual(["kondratovo.kamskaya.west-court.2292009.x1-z3","kondratovo.kamskaya.west-court.2292009.x2-z3"]);
 });
 it("uses the same standalone house and exact source roof projection, capped at 12 metres without fabricating a doorway",async()=>{
  const g=d.groups[h.id];
  expect(g.owner).toBe("x1-z3");
  expect(g.source).toEqual([["15/21490/9902",1419,h.id,12]]);
  expect(northwestHousing[h.id]).toEqual(g);
  const cards=northwestHousingCards.filter(v=>v.id.endsWith(h.id));
  expect(cards).toHaveLength(1);
  const standalone=await cards[0]!.build({lod:"near"});
  expect(standalone.meshes.some(m=>m.surfaces?.some(p=>p.part.endsWith(".roof")))).toBe(true);
  const scene=new Survey("near");drawNorthwestHousing(scene,g.owner);
  expect(getParts(scene).some(q=>q.part.includes("older-brick-walk-up.b"+h.id))).toBe(true);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);expect(drawKamskayaBrickWalkUp(s,h.id,g,[0,0])).toBe(true);
   const roof=typed(s,".roof");
   expect(Math.min(...roof.map(v=>v[1]))).toBeCloseTo(9.55,3);
   expect(Math.max(...roof.map(v=>v[1]))).toBe(12);
   const res=roof.reduce((n,p,i)=>i%3?n:n+Math.abs(cross([p[0],p[2]], [roof[i+1]![0],roof[i+1]![2]],[roof[i+2]![0],roof[i+2]![2]])),0);
   const plan=g.tops.reduce((n,[y,x,z,X,Z,u,v])=>n+Math.abs(cross([x!,z!],[X!,Z!],[u!,v!])),0);
   expect(res).toBeCloseTo(plan,2);
   expect(getParts(s).some(q=>q.part.includes("door"))).toBe(false);
  }
 });
});
