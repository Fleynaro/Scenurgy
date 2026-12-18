
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as no4} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4292480328";
import {owner as annex} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g6166030229";
import {drawFourApproach,fourApproach} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/four-approach";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));

describe("visible Yablokova #4 entrance and the 14211994 footway",()=>{
 it("ties a single 6.63m apron to the exact source entrance and retained footway axis",()=>{
  const [a,b]=fourApproach.sourceLeg,j=fourApproach.sidewalkJoin,e=fourApproach.entry;
  const [dx,dz]=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(dx,dz);
  expect(fourApproach.entryId).toBe("1776243");
  expect(fourApproach.abscissae[1]-fourApproach.abscissae[0]).toBe(68.5);
  expect(Math.abs((j[0]-a[0])*dz-(j[1]-a[1])*dx)/l).toBeLessThan(.0001);
  expect(Math.hypot(j[0]-e[0],j[1]-e[1])).toBeCloseTo(6.63351,4);
  expect(Math.abs((j[0]-e[0])*dx+(j[1]-e[1])*dz)).toBeLessThan(.1);
  const aCell=new Survey("near"),bCell=new Survey("near");
  drawFourApproach(aCell,"x11-z10");drawFourApproach(bCell,"x11-z11");
  expect(parts(aCell).some(x=>x.endsWith(".entryRoof"))).toBe(true);
  expect(parts(aCell).some(x=>x.endsWith(".rampHandrail"))).toBe(true);
  expect(parts(bCell).some(x=>x.includes(".publicApron."))).toBe(true);
  for(const [s,side] of [[aCell,-1],[bCell,1]] as const)
   for(const m of s.model().meshes)for(let k=2;k<m.positions.length;k+=3)
    expect((m.positions[k]!-1056)*side).toBeGreaterThanOrEqual(-.001);
  const far=new Survey("far");drawFourApproach(far,"x11-z10");
  expect(parts(far).some(x=>x.includes(".streetWalk."))).toBe(true);
  expect(parts(far).some(x=>x.endsWith(".rampHandrail"))).toBe(false);
 });
 it("keeps all official entries, terraces only the photographed wall and adds no service access",()=>{
  const s=new Survey("near"),f=no4.place(s);
  expect(f.sourceEntranceCount).toBe(2);
  expect(f.modeledEntrances).toBe(2);
  expect(f.maxHeightM).toBe(51);
  expect(parts(s).some(x=>x.endsWith(".balconySlab"))).toBe(true);
  expect(parts(s).some(x=>x.endsWith(".entryDoorGlass"))).toBe(true);
  const other=new Survey("near"),u=annex.place(other);
  expect(u.sourceEntranceCount).toBe(0);
  expect(u.modeledEntrances).toBe(0);
  expect(parts(other).some(x=>x.endsWith(".commercialBluePanel"))).toBe(true);
  expect(parts(other).some(x=>x.endsWith(".entryDoorGlass"))).toBe(false);
 });
});
