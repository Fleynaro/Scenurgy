import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner,utility6799068504Evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/g6799068504";
import {drawEastMidDistrict} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/district-layer";
import {drawOutdoorArtemyevskayaWalk,outdoorArtemyevskayaWalkSource as source,outdoorArtemyevskayaWalkBounds as bounds,outdoorArtemyevskayaWalkMetrics as m} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-artemyevskaya-street-walk";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("Artemyevskaya timber shell and original street walks",()=>{
 it("keeps the archived footprint, top and roof topology exactly, no door or window",()=>{
  const arc=new Survey("near");owner.place(arc,"archive");
  const summary=(s:Survey)=>{
   const coord=s.model().meshes.flatMap(m=>[...m.positions]);
   return [0,1,2].flatMap(a=>{
    const f=coord.filter((_,i)=>i%3===a);return [Math.min(...f),Math.max(...f)];
   });
  };
  const expected=summary(arc);expect(expected[3]).toBe(3);
  const counts=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod),f=owner.place(s);const meshes=s.model().meshes;
   expect(summary(s)).toEqual(expected);
   expect(f).toMatchObject({modeledEntrances:0,modeledWindows:0});
   expect(meshes.some(m=>m.material==="real-cities:observedLarch")).toBe(true);
   const area=meshes.flatMap(g=>g.surfaces??[]).find(q=>q.part.endsWith(".roof"));
   expect(area?.indexCount).toBe(6);
   return meshes.reduce((n,m)=>n+m.indices.length/3,0);
  });
  expect(utility6799068504Evidence.images).toHaveLength(2);
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
  const own=new Survey("near"),other=new Survey("near");
  drawEastMidDistrict(own,"x10-z9");drawEastMidDistrict(other,"x10-z8");
  expect(own.model().meshes.some(m=>m.material==="real-cities:observedLarch")).toBe(true);
  expect(other.model().meshes.some(m=>m.material==="real-cities:observedLarch")).toBe(false);
 });
 it("keeps two signed axes in their explicit street section, with a closed seam and no private extension",()=>{
  expect(source.walks.map(w=>[w.source.id,w.source.index])).toEqual([["14223578",360],["6472025",372]]);
  expect(source.walks[0]!.points.at(-1)).toEqual(source.walks[1]!.points[0]);expect(source.join).toEqual([987.42952,858.70601]);
  expect(m.jointGapM2).toBe(0);
  expect(m.groundM2).toBeGreaterThan(145);
  expect(source.walks[0]!.points.length).toBe(3);
 });
 it("streams both sidewalk parts once in plain geometric bounds",()=>{
  expect(Object.keys(bounds).sort()).toEqual(["x10-z8","x10-z9"]);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const cell of Object.keys(bounds)){
    const s=new Survey(lod),report=drawShkolnayaObservedGround(s,cell),box=bounds[cell as keyof typeof bounds]!;
    expect(report.outdoorStreetWalk).toBeGreaterThan(0);
    count+=report.outdoorStreetWalk;
    const solo=new Survey(lod);drawOutdoorArtemyevskayaWalk(solo,cell);
    for(const mesh of solo.model().meshes){
     expect(mesh.stock).toBe("paving");
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(box[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(box[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(.067,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(box[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(box[3]!);
     }
    }
   }
   expect(count).toBe(drawOutdoorArtemyevskayaWalk(new Survey(lod)));
  }
 });
});