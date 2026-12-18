import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodNabFootway as draw,vodNabFootwayCellBounds as bounds,vodNabFootwayOwners as owners,vodNabFootwaySource as source,vodNabFootwayGuardRuns as runs,vodNabFootwayRailPanels as panels,vodNabFootwayWidthM as width} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-vodoprovodnaya-footway";
const ts=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Reviewed Vodoprovodnaya footway frontage",()=>{
 it("leaves an open mouth and one continuous existing sidewalk without duplicating its pavement",()=>{
  expect(source.walkRef).toEqual(["1681789",191]);expect(source.mouthRef).toEqual(["11247164",141]);
  expect(source.mouthCross).toEqual([502.811542,399.946884]);expect(width).toBe(1.55);
  expect(runs[1][0]-runs[0][1]).toBe(11);
  const [a,b]=source.mouthAxis,dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,d=Math.hypot(dx,dz);
  for(const panel of panels)for(const [x,z] of [panel.p,panel.q]){
   const dist=Math.abs(dx*(z-a![1]!)-dz*(x-a![0]!))/d;
   expect(dist).toBeGreaterThan(4.5);
   const [l,s,r,n]=bounds[panel.cell]!;
   expect(x).toBeGreaterThan(l!);expect(x).toBeLessThan(r!);
   expect(z).toBeGreaterThan(s!);expect(z).toBeLessThan(n!);
  }
 });
 it("holds the same separate original owners and heights, with a cheap overview",()=>{
  expect(owners.map(o=>o.id).sort()).toEqual(["6799074874","6985986880"]);
  for(const owner of owners)for(const lod of ["near","mid","far"] as const){
   const archive=owner.place(new Survey(lod),"archive"),seen=owner.place(new Survey(lod),"panorama");
   expect(archive.archiveRoofMaxM).toBe(3);expect(seen.displayedRoofMaxM).toBe(3);
   expect(seen.exactWallEdges).toBe(4);expect(seen.verifiedPublicStations).toBeGreaterThanOrEqual(2);
  }
  const n=new Survey("near"),f=new Survey("far"),o=new Survey("far");
  expect(draw(n)).toEqual({guardPanels:24,vergePatches:12,owners:2});
  expect(draw(f)).toEqual({guardPanels:24,vergePatches:12,owners:2});
  expect(draw(o,undefined,true)).toEqual({guardPanels:0,vergePatches:12,owners:2});
  expect(ts(o)).toBeLessThan(ts(f));expect(ts(f)).toBeLessThan(ts(n));
  const per=Object.keys(bounds).map(k=>draw(new Survey("mid"),k));
  expect(per.reduce((n,r)=>n+r.guardPanels,0)).toBe(24);
  expect(per.reduce((n,r)=>n+r.owners,0)).toBe(2);
 });
});