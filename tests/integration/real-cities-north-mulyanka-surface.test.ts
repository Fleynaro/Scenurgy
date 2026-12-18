import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {nominalMulyankaSurfaceY,mulyankaSurfaceSource as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-surface";
import {drawNorthMulyankaSurface as draw,northMulyankaSurfaceMetrics as metrics,northMulyankaSurfaceBounds as owners,northMulyankaSurfaceSource as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/river-north-surface";

describe("The original Mulyanka north surface",()=>{
 it("selects only the four archive parts and preserves the red-frame cut",()=>{
  expect(src.parts.map(p=>[p.tile,p.index,p.id])).toEqual([["15/21492/9901",1162,"18839718"],["15/21493/9901",66,"18839718"],
       ["15/21492/9900",474,"18839718"],["15/21493/9900",921,"18839718"]]);
  expect(src.windowWGS84[1]).toBe(old.windowWGS84[3]);
  expect(src.windowWGS84[3]).toBe(57.99239);
  expect(metrics.components).toBe(2);
  expect(metrics.componentGapM).toBeCloseTo(46.926,2);
  expect(metrics.waterAreaM2).toBeCloseTo(35628.866,2);
  expect(metrics.pageSeamAreaM2).toBeLessThan(14);
  expect(metrics.archiveAreaM2+metrics.pageSeamAreaM2).toBeCloseTo(metrics.waterAreaM2,6);
 });
 it.each(["near","mid","far"] as const)("reassembles the same purely horizontal source polygons (%s)",lod=>{
  const patches=new Survey(lod),n=draw(patches);
  let count=0,tileArea=0;
  const cells:number[]=[];
  for(const [id,b] of Object.entries(owners)){
   const tile=new Survey(lod);count+=draw(tile,id);
   for(const g of tile.model().meshes){
    expect(g.material).toBe("real-cities:stillWaterLayout");
    const v=g.positions;cells.push(...v);
    for(let i=0;i<v.length;i+=9){
     const x=v[i]!,z=v[i+2]!,a=v[i+3]!-x,c=v[i+5]!-z,d=v[i+6]!-x,f=v[i+8]!-z;
     tileArea+=Math.abs(a*f-c*d)/2;
     for(let j=0;j<9;j+=3){
      expect(v[i+j]!).toBeGreaterThanOrEqual(b[0]!-.0002);
      expect(v[i+j+2]!).toBeGreaterThanOrEqual(b[1]!-.0002);
      expect(v[i+j]!).toBeLessThanOrEqual(b[2]!+.0002);
      expect(v[i+j+2]!).toBeLessThanOrEqual(b[3]!+.0002);
      expect(v[i+j+1]!).toBeCloseTo(nominalMulyankaSurfaceY,5);
     }
    }
   }
  }
  expect(patches.model().meshes.flatMap(g=>Array.from(g.positions))).toEqual(cells);
  expect(Math.abs(tileArea-metrics.waterAreaM2)).toBeLessThan(.35);
  expect(count).toBe(n);
  expect(draw(new Survey(lod),"x20-z30")).toBe(0);
 });
});
