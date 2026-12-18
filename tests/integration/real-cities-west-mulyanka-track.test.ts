import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWestMulyankaTrack as draw,westMulyankaTrackSource as src,westMulyankaTrackMetrics as metrics,westMulyankaTrackCellBounds as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-public-track";

describe("West Mulyanka source track",()=>{
 it("ties only at the two shared source vertices",()=>{
  expect(src.road.id).toBe("11437416");expect(src.tie.id).toBe("11437415");
  const road=src.road.lines[0]!;
  expect(src.road.vertexRanges).toEqual([[0,11]]);
  expect(road[0]).toEqual(src.tie.lines[0]![1]);
  expect(road.at(-1)).toEqual(src.tie.lines[1]![1]);
  expect(metrics.lengthM).toBeCloseTo(203.82645,4);
  expect(metrics.sidewalks).toBeNull();
 });
 it.each(["near","mid","far"] as const)("preserves absolute coordinates and junction area under streaming (%s)",lod=>{
  let sum=0;
  const full=new Survey(lod),read=draw(full);
  expect(read).toBeCloseTo(metrics.planAreaM2,5);
  expect(read).toBeGreaterThan(1160);expect(read).toBeLessThan(1180);
  const scene=full.model().meshes,cellMeshes=[];
  for(const [cell,b] of Object.entries(owners)){
   const actual=new Survey(lod);sum+=draw(actual,cell);
   for(const m of actual.model().meshes){
    cellMeshes.push(m);
    for(let i=0;i<m.positions.length;i+=3){
     const x=m.positions[i]!,z=m.positions[i+2]!;
     expect(x).toBeGreaterThanOrEqual(b[0]-.0002);
     expect(z).toBeGreaterThanOrEqual(b[1]-.0002);
     expect(x).toBeLessThanOrEqual(b[2]+.0002);
     expect(z).toBeLessThanOrEqual(b[3]+.0002);
    }
   }
  }
  expect(scene.flatMap(m=>Array.from(m.positions))).toStrictEqual(cellMeshes.flatMap(m=>Array.from(m.positions)));
  expect(scene.flatMap(m=>m.surfaces?.map(p=>p.part)??[])).toStrictEqual(cellMeshes.flatMap(m=>m.surfaces?.map(p=>p.part)??[]));
  expect(sum).toBeCloseTo(read,7);
  const empty=new Survey(lod);
  expect(draw(empty,"x9-z7")).toBe(0);
  expect(empty.model().meshes).toHaveLength(0);
 });
});
