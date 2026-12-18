import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaEasternPublicMouth,kamskayaEasternPublicMouthEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-eastern-public-mouth";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {westKamskayaContinuationEvidence as kama} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation";

const area=(t:number[][])=>Math.abs((t[1]![0]!-t[0]![0]!)*(t[2]![1]!-t[0]![1]!)-(t[1]![1]!-t[0]![1]!)*(t[2]![0]!-t[0]![0]!))/2;
describe("photograph-confirmed east entrance from Kamskaya",()=>{
 it("binds the real near-side access and does not draw the distant candidate",()=>{
  expect(ev.paths.map(v=>[v.tile,v.row,v.id,v.lengthM])).toEqual([["15/21490/9901",48,"3642942",80.664]]);
  expect(ev.paths[0]!.axis).toEqual([[-28.588,825.58],[-1.931,841.765],[7.907,848.746],[37.777,871.278]]);
  expect(ev.observations).toEqual({mouthRefs:[1759222562,1759222565],farJoinStatus:"uncertain-not-built"});
  expect(ev.connections.kamskayaAxisCrossing).toEqual(kama.connections.junctionCandidatesNotDrawn.find(j=>j.row===48)?.anchor);
  expect(ev.connections.existingPavementOverlapM2).toBeCloseTo(15.899,3);
  expect(ev.connections.buildingsTrimM2).toBe(0);
 });
 it("places ten nonoverlapping ground triangles in three exact active cells",()=>{
  expect(Object.keys(ev.cells)).toEqual(["x-1-z8","x0-z8","x0-z9"]);
  const ts=Object.values(ev.cells).flat();
  expect(ts).toHaveLength(10);
  expect(ts.every(t=>area(t)>0)).toBe(true);
  expect(ts.reduce((s,t)=>s+area(t),0)).toBeCloseTo(ev.roadAreaM2,1);
  for(const lod of ["near","mid","far"] as const)for(const [cell,tris] of Object.entries(ev.cells)){
   const s=new Survey(lod),direct=new Survey(lod);
   expect(northwestPublicBranchesBounds[cell]).toBeDefined();
   expect(drawKamskayaEasternPublicMouth(direct,cell)).toBe(tris.length);
   drawNorthwestPublicBranches(s,cell);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).filter(q=>q.part.includes("eastern-public-mouth")).map(q=>q.part)).toEqual(["kondratovo.kamskaya.eastern-public-mouth."+cell]);
  }
 });
 it("uses the four verified source owner geometries once each and no guessed facade",()=>{
  expect(Object.keys(ev.groups)).toEqual(["2101836931","2101837131","2101837441","6457487162"]);
  for(const [id,g] of Object.entries(ev.groups)){
   expect(g.source).toHaveLength(1);
   expect(ev.sharedOwnersExcluded).not.toContain(id);
   expect(g.plans).toHaveLength(0);
   expect(northwestHousing[id]).toEqual(g);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
  }
  expect(ev.sharedOwnersExcluded).toEqual(expect.arrayContaining(["1580153924"]));
 });
});
