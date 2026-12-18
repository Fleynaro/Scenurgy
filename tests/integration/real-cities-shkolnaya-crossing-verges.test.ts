import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaCrossingVerges,shkolnayaCrossingVergeAreaM2,shkolnayaCrossingVergeBounds as bounds,shkolnayaCrossingVergeSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-verges";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("Surveyed lawns at the lower Shkolnaya zebra",()=>{
 it("takes only unique original 2D planting areas, not duplicate lots or new access",()=>{
  expect(source.patches.map(q=>q.source.id)).toEqual(["1701896","1884178","2549928","1524113"]);
  expect(source.noDuplicateIds).toEqual(["1701891","1701892"]);
  expect(shkolnayaCrossingVergeAreaM2).toBeGreaterThan(2000);
 });
 it("passes the exact grass geometry once through each overlapping chunk",()=>{
  const keys=Object.keys(bounds).sort();
  expect(keys).toEqual(["x10-z10","x10-z9","x11-z9"]);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const cell of keys){
    const s=new Survey(lod),r=drawShkolnayaObservedGround(s,cell),b=bounds[cell as keyof typeof bounds];
    expect(r.verges).toBeGreaterThan(0);
    count+=r.verges;
    const layer=new Survey(lod);drawShkolnayaCrossingVerges(layer,cell);
    for(const mesh of layer.model().meshes){
     expect(mesh.stock).toBe("turf");
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(b[0]!);
      expect(mesh.positions[i]!).toBeLessThanOrEqual(b[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(.016,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(b[1]!);
      expect(mesh.positions[i+2]!).toBeLessThanOrEqual(b[3]!);
     }
    }
   }
   expect(count).toBe(drawShkolnayaCrossingVerges(new Survey(lod)));
  }
 });
});