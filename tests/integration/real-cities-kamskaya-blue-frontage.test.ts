import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaBlueFrontage,kamskayaBlueFrontageEvidence as ev,kamskayaBlueFrontageBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-blue-frontage";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
const prefix="kondratovo.kamskaya.blue-frontage.";
const ranges=(d:Survey)=>d.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.startsWith(prefix)));
const vertices=(d:Survey,key:string)=>d.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.startsWith(prefix+key)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));
describe("Kamskaya confirmed tree foot and nine metres of partial painted fence",()=>{
 it("ties both objects to independent public bearings and keeps the corridor clear",()=>{
  expect(new Set(ev.tree.picks.map(x=>x.station)).size).toBe(3);
  expect(new Set(ev.fence.picks.map(x=>x.station)).size).toBe(3);
  expect(ev.tree.at).toEqual([53.905,658.979]);expect(ev.tree.maxBearingResidualM).toBeLessThan(.5);
  expect(ev.fence.axis[0]).toEqual([35.255,669.35]);expect(ev.fence.northPostBearingResidualM).toBeLessThan(.1);
  const [a,b]=ev.fence.axis;
  expect(Math.hypot(a![0]!-b![0]!,a![1]!-b![1]!)).toBeCloseTo(9,3);
  expect(ev.minimumDistances.treeToPublicWalkM).toBeGreaterThan(2);
  expect(ev.minimumDistances.fenceToPublicWalkM).toBeGreaterThan(15);
  expect(ev.minimumDistances.fenceToSourceRoadM).toBeGreaterThan(20);
 });
 it("renders through Models only in the actual detailed stream cell and omits the coarse view",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),direct=new Survey(lod),wrong=new Survey(lod),plan=new Survey(lod);
   const id=ev.owner;
   expect(id).toBe("x0-z6");
   expect(drawKamskayaBlueFrontage(direct,id)).toBe(2);drawNorthwestPublicBranches(s,id);
   expect(ranges(s).map(q=>q.part)).toEqual(ranges(direct).map(q=>q.part));
   expect(drawKamskayaBlueFrontage(wrong,"x1-z6")).toBe(0);
   drawNorthwestPublicBranches(plan,id,true);expect(ranges(plan)).toHaveLength(0);
   expect(ranges(wrong)).toHaveLength(0);
   counts.push(ranges(s).reduce((n,r)=>n+r.indexCount/3,0));
   expect(ranges(s).some(q=>q.part.includes("gate"))).toBe(false);
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("contains both objects inside the exact streamed bounds with no overflow into other cells",()=>{
  const s=new Survey("near");drawKamskayaBlueFrontage(s,ev.owner);
  const [x,z,X,Z]=kamskayaBlueFrontageBounds[ev.owner]!;
  const [a,b,A,B]=northwestPublicBranchesBounds[ev.owner]!;
  expect(a<=x&&b<=z&&A>=X&&B>=Z).toBe(true);
  for(const [e,y,n] of vertices(s,"")){
   expect(e).toBeGreaterThanOrEqual(x-.001);expect(e).toBeLessThanOrEqual(X+.001);
   expect(n).toBeGreaterThanOrEqual(z-.001);expect(n).toBeLessThanOrEqual(Z+.001);
   expect(y).toBeGreaterThanOrEqual(-.035); // Grounded fence posts are embedded 28 mm.
  }
  expect(Math.max(...vertices(s,"tree").map(p=>p[1]))).toBeGreaterThan(6);
  expect(Math.max(...vertices(s,"fence").map(p=>p[1]))).toBeLessThan(1.7);
 });
});