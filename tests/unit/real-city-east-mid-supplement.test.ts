import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {eastMidSupplementLoads as loads} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/loads";
import {eastMidSupplementOwnersByCell as cells,drawEastMidSupplementCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/cells";
import {eastMidArchiveLoads as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/loads";
import survey from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/survey.json";
const sources=import.meta.glob<{default:{id:string;parts:{id:string;h:number|null;minH:number;polys:{rings:number[][][];roof:number[]}[]}[]}}>("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/g*.json",{eager:true});
const area=(r:number[][])=>Math.abs(r.reduce((a,p,i)=>{const q=r[(i+1)%r.length]!;return a+p[0]!*q[1]!-q[0]!*p[1]!;},0))/2;
describe("East-middle archive completion",()=>{
 it("binds all 6 parts once, checks uncropped projected shells, and never extrudes a missing height",async()=>{
  expect(Object.values(cells).flat().sort()).toEqual(Object.keys(loads).sort());
  expect(Object.keys(loads)).toHaveLength(6);
  expect(Object.keys(loads).filter(k=>prior[k])).toEqual([]);
  const fragments=new Set<number>();
  for(const {default:b} of Object.values(sources)){
   const r=survey[b.id as keyof typeof survey],pts=b.parts.flatMap(p=>p.polys.flatMap(g=>g.rings.flat()));
   const bb=[Math.min(...pts.map(p=>p[0]!)),Math.min(...pts.map(p=>p[1]!)),Math.max(...pts.map(p=>p[0]!)),Math.max(...pts.map(p=>p[1]!))];
   expect(bb).toEqual(r.bboxCm);
   expect(r.ownerCell).toBe("x"+Math.floor((bb[0]!+bb[2]!)/19200)+"-z"+Math.floor((bb[1]!+bb[3]!)/19200));
   expect(cells[r.ownerCell]).toContain(b.id);
   expect(b.parts).toHaveLength(1);
   const p=b.parts[0]!,f=r.fragments[0]!;expect(p.id).toBe(f.part);expect(p.h).toBe(f.h);expect(p.minH).toBe(f.minH);
   expect(fragments.has(f.index)).toBe(false);fragments.add(f.index);
   for(const g of p.polys){
    const v=g.rings.flat();let coverage=0;
    for(let i=0;i<g.roof.length;i+=3){const t=g.roof.slice(i,i+3).map(k=>v[k]!);expect(t.every(Boolean)).toBe(true);coverage+=area(t);}
    expect(Math.abs(coverage-(area(g.rings[0]!)-g.rings.slice(1).reduce((a,r)=>a+area(r),0)))).toBeLessThan(3);
   }
   for(const lod of ["near","mid","far"] as const)for(const mode of ["archive","panorama"] as const){
    const s=new Survey(lod);const build=await loads[b.id]!();build(s,mode);
    const m=s.model().meshes,ys=m.flatMap(k=>Array.from(k.positions).filter((_,i)=>i%3===1));
    expect(Math.max(...ys)).toBeCloseTo(p.h??.013,5);
    expect(Math.min(...ys)).toBeCloseTo(p.h!==null?p.minH:.013,5);
    const surface=m.flatMap(k=>k.surfaces??[]);
    expect(surface.some(k=>k.part.endsWith(".plan"))).toBe(p.h===null);
    expect(surface.some(k=>k.part.includes(".wall"))).toBe(p.h!==null);
   }
  }
  expect(fragments.size).toBe(6);
  const a=new Survey("near");expect(await drawEastMidSupplementCell(a,"x13-z10")).toBe(2);
  const b=new Survey("near");expect(await drawEastMidSupplementCell(b,"x0-z0")).toBe(0);
 });
});
