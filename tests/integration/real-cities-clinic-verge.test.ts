import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawClinicVerge,clinicVergeBounds,clinicVergeMetrics,clinicVergeSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-clinic-verge";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("Clinic frontage: signed lawn around the existing street",()=>{
 it("takes exactly two source lots, removes overlaps, and does not add access",()=>{
  expect(clinicVergeSource.patches.map(q=>q.source.id).sort()).toEqual(["1884172","1884190"]);
  expect(clinicVergeMetrics.squareM).toBeGreaterThan(1000);
  expect(Object.values(clinicVergeMetrics.overlapM2)).toEqual([0,0]);
 });
 it("streams each exact verge fragment once with unchanged position on all LODs",()=>{
  const keys=Object.keys(clinicVergeBounds).sort();
  expect(keys).toEqual(["x10-z8","x10-z9"]);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const cell of keys){
    const s=new Survey(lod),stamp=drawShkolnayaObservedGround(s,cell),b=clinicVergeBounds[cell as keyof typeof clinicVergeBounds];
    expect(stamp.clinicVerge).toBeGreaterThan(0);
    count+=stamp.clinicVerge;
    const alone=new Survey(lod);drawClinicVerge(alone,cell);
    for(const mesh of alone.model().meshes){
     expect(mesh.stock).toBe("turf");
     const tag=mesh.surfaces?.[0]?.part??"";
     expect(tag).toMatch(/^kondratovo\.clinicVerge\.1884/);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(b[0]!);
      expect(mesh.positions[i]!).toBeLessThanOrEqual(b[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(.017,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(b[1]!);
      expect(mesh.positions[i+2]!).toBeLessThanOrEqual(b[3]!);
     }
    }
   }
   expect(count).toBe(drawClinicVerge(new Survey(lod)));
  }
 });
});
