import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawMulyankaRiverSurface as draw,mulyankaSurfaceCellBounds as owners,mulyankaSurfaceMetrics as metrics,mulyankaSurfaceSource as src,nominalMulyankaSurfaceY as y} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-surface";

describe("Mulyanka original water footprint and west-bank walk",()=>{
 it("selects just the same source water polygon on the two signed pages and the real near-bank path",()=>{
  expect(src.parts.map(q=>[q.tile,q.featureId,q.index])).toEqual([["15/21492/9901","18839718",1162],["15/21493/9901","18839718",66]]);
  expect(src.parkPath.id).toBe("844460");expect(src.parkPath.cls).toBe("10_park");
  expect(metrics.waterAreaM2).toBeCloseTo(metrics.archiveWaterAreaM2+metrics.pageSeamAreaM2,5);
  expect(metrics.waterAreaM2).toBeCloseTo(60934.53,1);
  expect(metrics.pageSeamAreaM2).toBeLessThan(22);
  expect(metrics.pathM).toBeCloseTo(22.4793,3);
  expect(metrics.minPathToWaterM).toBeGreaterThan(3.9);
 });
 it.each(["near","mid","far"] as const)("reassembles both original shore shapes without gaining new area at game-cell cuts (%s)",lod=>{
  const batch=new Survey(lod),n=draw(batch);let count=0;
  let wet=0,walk=0;
  expect(n).toBeGreaterThan(90);
  expect(n).toBeLessThan(250);
  for(const [cell,b] of Object.entries(owners)){
   const s=new Survey(lod);count+=draw(s,cell);
   for(const m of s.model().meshes){
    const isWater=m.material==="real-cities:stillWaterLayout";
    const v=m.positions;
    for(let i=0;i<v.length;i+=9){
     const x=v[i]!,z=v[i+2]!,a=v[i+3]!-x,c=v[i+5]!-z,d=v[i+6]!-x,f=v[i+8]!-z;
     const area=Math.abs(a*f-c*d)/2;
     if(isWater)wet+=area;else walk+=area;
     for(let j=0;j<9;j+=3){
      expect(v[i+j]!).toBeGreaterThanOrEqual(b[0]!-.0002);
      expect(v[i+j+2]!).toBeGreaterThanOrEqual(b[1]!-.0002);
      expect(v[i+j]!).toBeLessThanOrEqual(b[2]!+.0002);
      expect(v[i+j+2]!).toBeLessThanOrEqual(b[3]!+.0002);
      expect(v[i+j+1]!).toBeCloseTo(isWater?y:.052,5);
     }
    }
   }
  }
  expect(count).toBe(n);
  expect(Math.abs(wet-metrics.waterAreaM2)).toBeLessThan(.5);
  expect(Math.abs(walk-metrics.pathAreaM2)).toBeLessThan(.015);
  const miss=new Survey(lod);expect(draw(miss,"x19-z20")).toBe(0);
  expect(miss.model().meshes).toHaveLength(0);
 });
});
