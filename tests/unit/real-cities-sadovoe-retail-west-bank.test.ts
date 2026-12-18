import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeRetailWestBank,sadovoeRetailWestBankEvidence as source,sadovoeRetailWestBankGeometry as mesh} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-retail-west-bank";

describe("Sadovoe west public bank",()=>{
 it("keeps all five source paths, with no lane overlap",()=>{
  expect(mesh.meters.sourceAxisUncovered).toEqual({"13683564":0,"18928614":0,"1264862":0,"18385724":0,"1385545":0});
  expect(mesh.meters.roadsSeparatedM2).toBe(0);
  expect(mesh.meters.archiveSidewalk).toBeCloseTo(36.26,2);
  expect(mesh.meters.rail).toBeCloseTo(21.7,2);
  expect(mesh.areasM2.tarmac).toBeGreaterThan(48);
  expect(mesh.areasM2.earth).toBeGreaterThan(36);
  expect(source.archive["13683564"]?.[0]).toEqual([433.83747,-377.59999]);
 });
 it("emits the same local materials in static and streamed full detail",()=>{
  const all=new Survey("near"), cell=new Survey("near"), elsewhere=new Survey("near");
  expect(drawSadovoeRetailWestBank(all)).toEqual(drawSadovoeRetailWestBank(cell,"x4-z-4"));
  expect(all.model().meshes).toEqual(cell.model().meshes);
  drawSadovoeRetailWestBank(elsewhere,"x5-z-4");
  expect(elsewhere.model().meshes).toHaveLength(0);
 });
 it("keeps rail posts/ground appearance through LODs, without Far infills or loose sections",()=>{
  const zincPositions:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),count=drawSadovoeRetailWestBank(s,source.cell);
   expect(count.westBankRailBays).toBe(11);
   expect(count.westBankRailPosts).toBe(12);
   expect(count.westBankPavingTriangles).toBeGreaterThan(0);
   expect(count.westBankDirtTriangles).toBeGreaterThan(0);
   const p=s.model().meshes.find(m=>m.part==="realcity.zinc");
   zincPositions.push(p?.positions.length??0);
  }
  expect(zincPositions[0]!).toBeGreaterThan(zincPositions[1]!);
  expect(zincPositions[1]!).toBeGreaterThan(zincPositions[2]!*2);
  for(const t of mesh.railPosts)expect(t[0]).toBeLessThan(421);
 });
});
