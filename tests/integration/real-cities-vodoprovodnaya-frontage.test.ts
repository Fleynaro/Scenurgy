
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodoprovodnayaFrontage,vodoprovodnayaFrontageBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/index";
import {drawVodoprovodnayaHousing,vodoprovodnayaHousingCell,vodoprovodnayaHousingSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/g5651297277";
import {drawVodoprovodnayaShelter,shelterBounds,shelterCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/g6982540800";
import {drawVodoprovodnayaWalk,vodoprovodnayaWalkSource,vodoprovodnayaWalkBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/walk";
const tags=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));

describe("two owners and a mapped sidewalk along Vodoprovodnaya",()=>{
 it("keeps all four signed source volumes and all six fragments on their original bounds",()=>{
  expect(vodoprovodnayaHousingSource.parts).toHaveLength(4);
  expect(vodoprovodnayaHousingSource.parts.flatMap(p=>p.fragments)).toHaveLength(6);
  expect(vodoprovodnayaHousingSource.parts.every(p=>p.heightM===48)).toBe(true);
  expect(vodoprovodnayaHousingSource.archiveEntranceCount).toBe(0);
  const a=new Survey("near"), f=drawVodoprovodnayaHousing(a,vodoprovodnayaHousingCell);
  expect(f?.windowBanks).toBeGreaterThan(50);
  expect(tags(a).some(p=>p.endsWith(".recessedGlazing"))).toBe(true);
  const archive=new Survey("near");drawVodoprovodnayaHousing(archive,vodoprovodnayaHousingCell,false);
  expect(tags(archive).some(p=>p.endsWith(".recessedGlazing"))).toBe(false);
  expect(drawVodoprovodnayaHousing(new Survey("near"),"x1-z1")).toBeUndefined();
 });
 it("keeps observed metal shelter open, uses the verified original cell, and strips ribs in Far",()=>{
  const a=new Survey("near"),f=new Survey("far");drawVodoprovodnayaShelter(a,shelterCell);drawVodoprovodnayaShelter(f,shelterCell);
  expect(tags(a).some(p=>p.endsWith("openFrame"))).toBe(true);
  expect(tags(a).some(p=>p.includes("metalRib"))).toBe(true);
  expect(tags(f).some(p=>p.includes("metalRib"))).toBe(false);
  expect(Object.hasOwn(shelterBounds,shelterCell)).toBe(true);
 });
 it("adds only the public southern walkway without emitting restricted plot links",()=>{
  expect(vodoprovodnayaWalkSource.id).toBe("1681789");
  expect(vodoprovodnayaWalkSource.tile).toBe("15/21491/9902");
  const [a,b,c]=vodoprovodnayaWalkSource.axis;
  expect(Math.hypot(a[0]-b[0],a[1]-b[1])+Math.hypot(b[0]-c[0],b[1]-c[1])).toBeCloseTo(89.25,0);
  for(const [cell,b] of Object.entries(vodoprovodnayaWalkBounds)){
   const s=new Survey("near");drawVodoprovodnayaWalk(s,cell);
   expect(tags(s)).toEqual(["kondratovo.vodoprovodnaya.walk.1681789."+cell]);
   const g=s.model().meshes[0]!;
   for(let j=0;j<g.positions.length;j+=3){
    expect(g.positions[j]).toBeGreaterThanOrEqual(b[0]-.001);
    expect(g.positions[j]).toBeLessThanOrEqual(b[2]+.001);
    expect(g.positions[j+2]).toBeGreaterThanOrEqual(b[1]-.001);
    expect(g.positions[j+2]).toBeLessThanOrEqual(b[3]+.001);
   }
  }
  expect(Object.hasOwn(vodoprovodnayaFrontageBounds,shelterCell)).toBe(true);
  const clean=new Survey("near");drawVodoprovodnayaFrontage(clean,shelterCell,false);
  expect(tags(clean)).toEqual([]);
 });
});
