import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {public4071072825 as target,public4071072825Bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-public-4071072825";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("Generalized public exterior by Shkolnaya",()=>{
 it("retains the archive row and main roof height without claiming unseen details",()=>{
  expect([target.source.owner,target.source.tile,target.source.row,target.source.type]).toEqual(["4071072825","15/21492/9901",1285,"generalized-civic-block"]);
  expect(target.source.archiveHeightM).toBe(9);
  expect(target.source.approximation.roofUpstandM).toBeGreaterThan(9);
  expect(new Set(target.source.views.map(p=>p.date)).size).toBeGreaterThan(1);
  expect(target.cell).toBe("x9-z9");expect(Object.keys(public4071072825Bounds)).toEqual([target.cell]);
 });
 it("keeps all vertices in the generalized box and renders exactly once",()=>{
  const s=new Survey("near"),res=drawShkolnayaObservedGround(s,target.cell).publicExterior!;
  expect(res.archiveEntrances).toBe(0);
  expect(res.observedSides).toBe(3);
  expect(res.glazedOpenings).toBe(150);
  expect(drawShkolnayaObservedGround(new Survey("near"),"x10-z9").publicExterior).toBeUndefined();
  const [x0,z0,x1,z1]=target.bounds;
  const e=new Survey("near");target.place(e);
  for(const mesh of e.model().meshes){
   for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|interior|door|access|terrain|camera/i);
   for(let i=0;i<mesh.positions.length;i+=3){
    expect(mesh.positions[i]!).toBeGreaterThanOrEqual(x0);expect(mesh.positions[i]!).toBeLessThanOrEqual(x1);
    expect(mesh.positions[i+1]!).toBeGreaterThanOrEqual(0);expect(mesh.positions[i+1]!).toBeLessThanOrEqual(11.551);
    expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(z0);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(z1);
   }
  }
 });
 it("offers an independent LOD card with authentic paint, three-row far contrast and no photos",()=>{
  const levels=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod),f=target.place(s);
   expect(f?.windowRows).toBe(3);
   const models=s.model().meshes;
   expect(models.some(m=>m.material==="real-cities:civicBlue")).toBe(true);
   expect(models.some(m=>m.material==="real-cities:civicGreen")).toBe(true);
   expect(models.some(m=>m.material==="real-cities:civicYellow")).toBe(true);
   return models.reduce((n,m)=>n+m.indices.length/3,0);
  });
  expect(levels[0]!).toBeGreaterThan(levels[1]!);expect(levels[1]!).toBeGreaterThan(levels[2]!);
  expect(target.card.id).toBe("perm-kondratovo-public-4071072825");
 });
});
