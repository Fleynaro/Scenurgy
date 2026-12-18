import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {eastMidArchiveLoads as load} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/loads";
import rows from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/survey.json";
const sources=import.meta.glob<{default:{id:string;parts:{id:string;h:number;minH:number;polys:{rings:number[][][];roof:number[]}[]}[]}}>("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g*.json",{eager:true});
const area=(r:number[][])=>Math.abs(r.reduce((a,p,i)=>{const q=r[(i+1)%r.length]!;return a+p[0]!*q[1]!-q[0]!*p[1]!;},0))/2;
describe("Kondratovo eastern archive-only parcels",()=>{
 it("copies 30 physical parts under eight independent owners and never moves the source roofs or owner cells",async()=>{
  expect(Object.keys(load).sort()).toEqual(Object.keys(rows).sort());
  expect(Object.values(rows).reduce((a,r)=>a+r.fragments.length,0)).toBe(30);
  const fragments=new Set<number>();
  for(const {default:b} of Object.values(sources)){
   const r=rows[b.id as keyof typeof rows];const verts=b.parts.flatMap(p=>p.polys.flatMap(g=>g.rings.flat()));
   const bb=[Math.min(...verts.map(p=>p[0]!)),Math.min(...verts.map(p=>p[1]!)),Math.max(...verts.map(p=>p[0]!)),Math.max(...verts.map(p=>p[1]!))];expect(bb).toEqual(r.bboxCm);
   expect(r.ownerCell).toBe("x"+Math.floor((bb[0]!+bb[2]!)/19200)+"-z"+Math.floor((bb[1]!+bb[3]!)/19200));
   expect(b.parts.map(p=>p.id)).toEqual(r.fragments.map(f=>f.part));expect(b.parts.map(p=>p.h)).toEqual(r.fragments.map(f=>f.h));
   r.fragments.forEach(f=>{expect(fragments.has(f.index)).toBe(false);fragments.add(f.index);});
   for(const p of b.parts)for(const d of p.polys){
    const v=d.rings.flat();let coverage=0;for(let i=0;i<d.roof.length;i+=3){const t=d.roof.slice(i,i+3).map(k=>v[k]!);expect(t.every(Boolean)).toBe(true);coverage+=area(t);}
    expect(Math.abs(coverage-(area(d.rings[0]!)-d.rings.slice(1).reduce((a,r)=>a+area(r),0)))).toBeLessThan(5);
   }
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);const build=await load[b.id]!();build(s,"archive");
    const mesh=s.model().meshes;const ys=mesh.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));expect(Math.max(...ys)).toBe(r.heightM);expect(Math.min(...ys)).toBe(0);
    expect(mesh.flatMap(m=>m.surfaces??[]).every(t=>t.part.startsWith("archiveEastMid."+b.id+"."))).toBe(true);
   }
  }
  expect(fragments.size).toBe(30);
 });
});
