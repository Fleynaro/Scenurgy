import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodBrickBorder,vodBrickBorderSource as data,vodBrickBorderCellBounds,vodBrickBorderJoin} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-vodoprovodnaya-brick-border";
import {drawNortheastKamskayaBranchWalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-branch-walk";
import {house as a} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/4155247406";
import {house as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/3904604730";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
describe("public Vodoprovodnaya brick border",()=>{
 it("continues the real source axis and leaves the photographed aperture",()=>{
  expect(data.roadRef).toEqual(["7678982",111]);
  expect(data.spanM[1]!-data.spanM[0]!).toBeCloseTo(80.7,5);
  expect(data.flushM[1]!-data.flushM[0]!).toBeCloseTo(6.443,2);
  expect(data.fences.map(f=>f.index)).toEqual([639,658]);
  expect(data.fences.reduce((x,a)=>x+a.lengthM,0)).toBeCloseTo(32.96,2);
 });
 it("joins the existing walk's actual three-dimensional end rail and curb vertices",()=>{
  const s=new Survey("near");drawNortheastKamskayaBranchWalk(s);
  for(const p of vodBrickBorderJoin.old){
   let best=Infinity;
   for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3)best=Math.min(best,Math.hypot(m.positions[i]!-p[0],m.positions[i+1]!-p[1],m.positions[i+2]!-p[2]));
   expect(best).toBeLessThan(.00008);
  }
  expect(vodBrickBorderJoin.previousRail.previous).not.toBe(true);
 });
 it("owns its stream cells once and respects panorama-only detail",()=>{
  const d=new Survey("near"),all=drawVodBrickBorder(d),ks=Object.keys(vodBrickBorderCellBounds);
  expect(ks).toContain("x3-z2");expect(ks).toContain("x4-z2");
  for(const f of Object.keys(all) as (keyof typeof all)[])expect(ks.reduce((n,k)=>n+drawVodBrickBorder(new Survey("near"),k)[f],0)).toEqual(all[f]);
  expect(all.rails).toBeGreaterThan(30);expect(all.walls).toBeGreaterThan(8);
  const x=new Survey("far");drawVodBrickBorder(x,undefined,true,true);drawVodBrickBorder(x,undefined,false,false);expect(x.model().meshes).toHaveLength(0);
 });
 it("leaves both archive heights and raw roof modes untouched; outputs no false openings",()=>{
  for(const h of [a,b]){
   expect(h.source.parts[0]!.h).toBe(3);
   const detail=new Survey("near"),raw=new Survey("near"); const r=h.place(detail);h.place(raw,"archive");
   expect(r.windows).toEqual(0);expect(r.doors).toEqual(0);
   expect(parts(detail).some(p=>String(p.partType).includes("partialPhotoRoof"))).toBe(true);
   expect(parts(raw).some(p=>String(p.partType).includes("partialPhotoRoof"))).toBe(false);
  }
 });
});