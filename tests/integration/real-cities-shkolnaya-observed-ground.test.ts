import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaObservedGround as draw,shkolnayaObservedGroundBounds as b,shkolnayaObservedGroundMetrics as m,shkolnayaObservedGroundEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground/index";
describe("Shkolnaya surveyed lawns and coarse public planting",()=>{
 it("clips all turf away from signed houses/paths and keeps fixtures clear",()=>{
  expect(m.sourcePatches).toBe(34);expect(m.groundM2).toBeGreaterThan(2300);
  expect(m.pavementOverlapM2).toBe(0);expect(m.minimumPropClearM).toBeGreaterThan(.6);expect(e).toHaveLength(3);
 });
 it("emits split patches once and keeps real geometry in the advertised game bounds",()=>{
  const keys=Object.keys(b),lo=draw(new Survey("far"));expect(keys.sort()).toEqual(["x10-z10","x10-z11","x10-z12","x10-z13","x10-z14","x10-z15","x10-z8","x10-z9","x11-z10","x11-z11","x11-z9","x8-z12","x8-z13","x8-z14","x8-z9","x9-z10","x9-z11","x9-z12","x9-z13","x9-z14","x9-z15","x9-z16","x9-z9"]);expect(lo.items).toBe(0);
  let faces=0,items=0;
  for(const j of keys){const s=new Survey("near"),r=draw(s,j),g=b[j as keyof typeof b];faces+=r.triangles;items+=r.items;
   for(const mesh of s.model().meshes)for(let i=0;i<mesh.positions.length;i+=3){
    const x=mesh.positions[i]!,z=mesh.positions[i+2]!;
    expect(x).toBeGreaterThanOrEqual(g[0]!);expect(x).toBeLessThanOrEqual(g[2]!);
    expect(z).toBeGreaterThanOrEqual(g[1]!);expect(z).toBeLessThanOrEqual(g[3]!);
   }}
  expect(faces).toBe(lo.triangles);expect(items).toBe(7);
 });
});