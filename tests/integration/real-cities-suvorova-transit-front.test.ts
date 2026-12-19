
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaTransitFront,suvorovaTransitBounds,suvorovaTransitCells,suvorovaTransitGeometry as geom,suvorovaTransitSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-transit-front";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-access/surface.generated.json";
import trace from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-seam/source.json";
const draw=(lod:"near"|"mid"|"far",cell?:string,overview=false)=>{
 const s=new Survey(lod),counts=drawSuvorovaTransitFront(s,cell,overview),m=s.model();
 return {counts,m,triangles:m.meshes.reduce((n,m)=>n+m.indices.length/3,0)};
};
describe("open photographed Suvorova transit pair",()=>{
 it("continues the exact 9904 axes and keeps distinct stops on opposite sides",()=>{
  expect(geom.roadAxis[0]).toEqual(before.roadAxis.at(-1));expect(geom.walkAxis[0]).toEqual(before.walkAxis.at(-1));
  expect(geom.roadAxis.at(-1)).toEqual(trace.road.line.at(-1));expect(geom.walkAxis.at(-1)).toEqual(trace.walk.line.at(-1));
  expect(geom.kerbStart).toEqual(before.curbs["x8-z-12"].at(-1)!.at(-1));
  expect([geom.oldRoadGapM,geom.oldWalkGapM]).toEqual([0,0]);
  expect(source.stops.map(x=>x.side)).toEqual([-1,1]);
  expect(geom.stops.west.flag).toEqual(source.stops[0]!.flag);expect(geom.stops.east.flag).toEqual(source.stops[1]!.flag);
  expect(geom.stops.east.stationM-geom.stops.west.stationM).toBeGreaterThan(35);
 });
 it("places only the confirmed open boarding furniture and unloads it in overview",()=>{
  expect(suvorovaTransitCells).toEqual(["x8-z-12","x9-z-12","x9-z-13"]);
  const n=draw("near"),f=draw("far"),o=draw("far",undefined,true);
  expect([n.counts.flags,n.counts.bench,n.counts.bin]).toEqual([2,2,1]);
  expect([f.counts.flags,f.counts.bench,f.counts.bin]).toEqual([2,2,1]);
  expect(o.counts.asphalt).toBeGreaterThan(0);
  expect([o.counts.bay,o.counts.platform,o.counts.flags,o.counts.bench,o.counts.bin]).toEqual([0,0,0,0,0]);
  expect(n.m.meshes.some(m=>m.surfaces!.some(s=>s.part.includes("shelter")))).toBe(false);
  expect(n.triangles).toBeGreaterThan(f.triangles);
  expect(suvorovaTransitCells.every(id=>suvorovaTransitBounds[id]?.length===4)).toBe(true);
 });
});
