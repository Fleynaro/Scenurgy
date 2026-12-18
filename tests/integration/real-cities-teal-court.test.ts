import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawTealCourt,tealCourtBounds,tealCourtChecks,tealCourtEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/teal-residential-court";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

const cell="x8-z9";
const distanceToLane=(x:number,z:number)=>Math.min(...tealCourtEvidence.sourceLane.nearbySegments.map(([a,b])=>{
 const dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,v=x-a![0]!,w=z-a![1]!;
 const u=Math.max(0,Math.min(1,(v*dx+w*dz)/(dx*dx+dz*dz)));
 return Math.hypot(v-u*dx,w-u*dz);
}));
describe("Observed teal residential courtyard",()=>{
 it("ties a local approximate observation to one official unmodified owner",()=>{
  expect(tealCourtEvidence.owner).toBe("5650946687");
  expect(tealCourtEvidence.observation.groundPlacement).toBe("approximate-single-station");
  expect(tealCourtEvidence.sourceLane.id).toBe("6676840");
  expect(tealCourtChecks.sourceLaneClearanceM).toBeGreaterThan(3.2);
  expect(tealCourtEvidence.withheld).toEqual(["seat-1","seat-2","pine-east","double-arm-lamp"]);
  expect(Object.keys(tealCourtBounds)).toEqual([cell]);
  expect(tealCourtChecks.sourceClearanceM).toBeGreaterThan(.30);
  expect(tealCourtChecks.surfaceAreaM2.pavers).toBe(0);
  expect(tealCourtChecks.surfaceAreaM2.planting).toBeGreaterThan(45);
 });
 it("emits the visible furniture only once, with decreasing detail",()=>{
  const results=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod),report=drawShkolnayaObservedGround(s,cell).tealCourt;
   return {report,count:s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0)};
  });
  const result=results[0]!.report;
  expect(result).toMatchObject({trees:2});
  expect(result.triangles).toBeGreaterThan(22);
  expect(results[1]!.report).toEqual(result);
  expect(results[2]!.report).toEqual({...result,trees:0});
  expect(results[0]!.count).toBeGreaterThan(results[1]!.count);
  expect(results[1]!.count).toBeGreaterThan(results[2]!.count);
  expect(drawTealCourt(new Survey("near"),"x9-z9")).toEqual({triangles:0,trees:0});
 });
 it("keeps plan/height, furniture and materials in the cell with no fake drive, people or cars",()=>{
  const s=new Survey("near");drawTealCourt(s,cell);
  const [minX,minZ,maxX,maxZ]=tealCourtBounds[cell]!;
  for(const mesh of s.model().meshes){
   expect(mesh.stock).toBeTruthy();
   for(let i=0;i<mesh.positions.length;i+=3){
    expect(mesh.positions[i]!).toBeGreaterThanOrEqual(minX!);
    expect(mesh.positions[i]!).toBeLessThanOrEqual(maxX!);
    expect(mesh.positions[i+1]!).toBeGreaterThanOrEqual(.02);
    expect(mesh.positions[i+1]!).toBeLessThan(4.5);
    // Plane, kerb and trunk must stay outside the actual archived lane. A pine crown may overhang.
    if(mesh.positions[i+1]!<.08)
     expect(distanceToLane(mesh.positions[i]!,mesh.positions[i+2]!)).toBeGreaterThan(3.60);
    expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(minZ!);
    expect(mesh.positions[i+2]!).toBeLessThanOrEqual(maxZ!);
   }
   for(const r of mesh.surfaces??[])expect(r.part).not.toMatch(/car|people|drive|entrance/i);
  }
 });
});