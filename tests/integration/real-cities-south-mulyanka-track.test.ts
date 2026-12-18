import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWestMulyankaTrack as legacy,westMulyankaTrackSource as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-public-track";
import {drawSouthMulyankaTrack as draw,southMulyankaTrackMetrics as metrics,southMulyankaTrackSource as source,southMulyankaTrackCellBounds as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-southern-track";

describe("Southern continuation of the west Mulyanka source track",()=>{
 it("selects just the two real source pieces, without bridging to Yablokova",()=>{
  expect(source.trunk.id).toBe("11437415");expect(source.south.id).toBe("3080505");
  expect(source.trunk.points[1]).toEqual(source.south.points[0]);
  expect(source.trunk.points.at(-1)).toEqual(old.tie.lines[0]![0]);
  expect(source.south.subIndex).toBe(0);
  expect(source.south.vertexRange).toEqual([0,9]);
  expect(metrics.lengthM).toBeCloseTo(337.08852,4);
  expect(metrics.sidewalks).toBeNull();
 });
 it.each(["near","mid","far"] as const)("shares the old profile at its cap and streams the same surface (%s)",lod=>{
  const all=new Survey(lod),before=new Survey(lod);legacy(before);const a=draw(all);
  expect(a).toBeCloseTo(metrics.planAreaM2,5);
  const pts=all.model().meshes.flatMap(m=>Array.from(m.positions));
  const owned=[];let total=0;
  for(const [cell,b] of Object.entries(owners)){
   const chunk=new Survey(lod);total+=draw(chunk,cell);
   for(const m of chunk.model().meshes){
    owned.push(...m.positions);
    for(let i=0;i<m.positions.length;i+=3){
     const x=m.positions[i]!,z=m.positions[i+2]!;
     expect(x).toBeGreaterThanOrEqual(b[0]-.0002);
     expect(z).toBeGreaterThanOrEqual(b[1]-.0002);
     expect(x).toBeLessThanOrEqual(b[2]+.0002);
     expect(z).toBeLessThanOrEqual(b[3]+.0002);
    }
   }
  }
  expect(pts).toEqual(owned);
  expect(total).toBeCloseTo(a,7);
  const [x,z]=source.trunk.points.at(-1)!.map(k=>k/1000);
  const cap=(p:number[])=>new Set(Array.from({length:p.length/3},(_,i)=>[p[i*3]!,p[i*3+2]!] as const)
   .filter(([a,b])=>Math.abs(Math.hypot(a-x!,b-z!)-source.widthM/2)<.0002)
   .map(([a,b])=>a+"|"+b));
  const nw=cap(pts),old=cap(before.model().meshes.flatMap(m=>Array.from(m.positions)));
  expect(nw.size).toBe(2);expect(nw).toEqual(old);
  const miss=new Survey(lod);expect(draw(miss,"x0-z0")).toBe(0);
  expect(miss.model().meshes).toHaveLength(0);
 });
});
