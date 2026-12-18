import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodOpenVerge as draw,vodOpenVergeOwners as owners,vodOpenVergeSource as source,vodOpenVergeSupports as supports,vodOpenVergeCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-open-verge";
describe("Photographed open verge at Vodoprovodnaya",()=>{
 it("keeps the existing street and footway clear of all the verge geometry",()=>{
  expect(source.walkRef).toEqual(["1681789",191]);expect(source.vergeM2).toBeCloseTo(572.5);
  const [a,b]=source.walkAxis,dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,d=Math.hypot(dx,dz);
  for(const [id,ts] of Object.entries(source.triangles))for(const t of ts)for(const p of t){
   const x=p[0]!/1000,z=p[1]!/1000,off=(dz*(x-a![0]!)-dx*(z-a![1]!))/d;
   expect(off).toBeGreaterThan(16.29);
   const [l,s,r,n]=bounds[id]!;
   expect(x).toBeGreaterThanOrEqual(l!);expect(z).toBeGreaterThanOrEqual(s!);
   expect(x).toBeLessThanOrEqual(r!);expect(z).toBeLessThanOrEqual(n!);
  }
 });
 it("places and streams two unique 3-m owners and the two connected observed supports once",()=>{
  expect(owners.map(o=>o.id).sort()).toEqual(["6985985830","6985986800"]);
  expect(new Set(supports.flatMap(s=>s.refs)).size).toBe(3);
  expect(Object.keys(bounds).sort()).toEqual(["x5-z4","x6-z4"]);
  for(const owner of owners)for(const lod of ["near","mid","far"] as const){
   expect(owner.place(new Survey(lod),"archive").archiveRoofMaxM).toBe(3);
   expect(owner.place(new Survey(lod),"panorama").displayedRoofMaxM).toBe(3);
  }
  expect(draw(new Survey("near"))).toEqual({owners:2,vergeTriangles:12,poles:2,wireSegments:18});
  expect(draw(new Survey("far"))).toEqual({owners:2,vergeTriangles:12,poles:2,wireSegments:0});
  expect(draw(new Survey("far"),undefined,true)).toEqual({owners:2,vergeTriangles:12,poles:0,wireSegments:0});
  const local=Object.keys(bounds).map(k=>draw(new Survey("near"),k));
  expect(local.reduce((n,r)=>n+r.wireSegments,0)).toBe(18);
  expect(local.reduce((n,r)=>n+r.owners,0)).toBe(2);
 });
});