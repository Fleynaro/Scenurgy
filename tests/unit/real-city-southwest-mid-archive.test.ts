import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {southwestMidLoads as loads,southwestMidOwnerCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/cells";
import {drawSouthwestMidOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/overview";
import survey from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/survey.json";

interface Source {id:string;parts:{id:string;h:number|null;polys:{rings:number[][][];roof:number[];extra?:number[][]}[]}[]}
const sources=import.meta.glob<{default:Source}>("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g*.json",{eager:true});
const area=(r:number[][])=>Math.abs(r.reduce((a,p,i)=>{const q=r[(i+1)%r.length]!;return a+p[0]!*q[1]!-q[0]!*p[1]!;},0))/2;
describe("Kondratovo southwest-middle archive shells",()=>{
 it("binds complete rough models once, keeps source contours and heights, and never extrudes a missing height",async()=>{
  const owners=Object.values(sources).map(x=>x.default);
  expect(Object.values(cells).flat().sort()).toEqual(Object.keys(loads).sort());
  expect(Object.keys(loads).sort()).toEqual(owners.map(o=>o.id).sort());
  expect(owners.length).toBeGreaterThanOrEqual(118);
  expect(owners.reduce((a,b)=>a+b.parts.length,0)).toBe(survey.parts);
  let missing=0;const archiveRows=new Set<string>();
  for(const b of owners){
   const meta=survey.owners[b.id as keyof typeof survey.owners];expect(meta).toBeDefined();
   const [lon,lat]=meta.centerWgs84,[west,south,east,north]=survey.bounds;
   expect(lon!>=west!&&lon!<east!&&lat!>=south!&&lat!<north!).toBe(true);
   const v=b.parts.flatMap(p=>p.polys.flatMap(g=>g.rings.flat()));
   const bb=[Math.min(...v.map(p=>p[0]!)),Math.min(...v.map(p=>p[1]!)),Math.max(...v.map(p=>p[0]!)),Math.max(...v.map(p=>p[1]!))];
   expect(bb).toEqual(meta.bboxCm);
   expect(meta.ownerCell).toBe("x"+Math.floor((bb[0]!+bb[2]!)/19200)+"-z"+Math.floor((bb[1]!+bb[3]!)/19200));
   expect(cells[meta.ownerCell]).toContain(b.id);
   for(const r of meta.refs){const k=r.tile+"/"+r.index;expect(archiveRows.has(k)).toBe(false);archiveRows.add(k);}
   for(const p of b.parts){
    if(p.h===null)missing++;
    expect(p.h).toBe((meta.partHeights as Record<string,number|null>)[p.id]);
    expect(meta.refs.some(r=>r.part===p.id&&r.h===p.h)).toBe(true);
    for(const g of p.polys){
     const u=[...g.rings.flat(),...(g.extra??[])];let coverage=0;
     for(let i=0;i<g.roof.length;i+=3){const t=g.roof.slice(i,i+3).map(k=>u[k]!);expect(t.every(Boolean)).toBe(true);coverage+=area(t);}
     expect(Math.abs(coverage-(area(g.rings[0]!)-g.rings.slice(1).reduce((a,r)=>a+area(r),0)))).toBeLessThan(14);
    }
   }
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod),f=await loads[b.id]!();f(s,"archive");
    const meshes=s.model().meshes;
    for(const p of b.parts){
     const key="archiveSouthwestMid."+b.id+"."+p.id+".";
     const surfaces=meshes.flatMap(m=>(m.surfaces??[]).filter(s=>s.part.startsWith(key)).map(s=>({m,s})));expect(surfaces.length).toBeGreaterThan(0);
     const ys=surfaces.flatMap(({m,s})=>Array.from(m.indices.slice(s.firstIndex,s.firstIndex+s.indexCount),i=>m.positions[i*3+1]!));
     expect(Math.max(...ys)).toBeCloseTo(p.h??.013,5);
     expect(Math.min(...ys)).toBeCloseTo(p.h===null?.013:0,5);
     expect(surfaces.some(({s})=>s.part.includes(".wall"))).toBe(p.h!==null);
    }
   }
  }
  expect(missing).toBe(survey.withoutHeight);expect(missing).toBeGreaterThan(0);
  expect(survey.seamOrOtherOwner).toEqual(["57229521","5651297277"]);
 },12000);
});
it("keeps all exact cap triangles but omits walls and the cells that already render detailed models",()=>{
 const s=new Survey("far");expect(drawSouthwestMidOverview(s)).toBe(Object.keys(loads).length);
 const a=s.model().meshes.flatMap(m=>m.surfaces??[]);
 expect(a.some(x=>x.part.endsWith(".plan"))).toBe(true);
 expect(a.every(x=>x.part.endsWith(".plan")||x.part.endsWith(".roof"))).toBe(true);
 const capIndexCount=Object.values(sources).flatMap(x=>x.default.parts.flatMap(p=>p.polys)).reduce((n,g)=>n+g.roof.length,0);
 expect(a.reduce((n,x)=>n+x.indexCount,0)).toBe(capIndexCount);
 const omitted=new Survey("far"),first=Object.keys(cells)[0]!;
 expect(drawSouthwestMidOverview(omitted,new Set([first]))).toBe(Object.keys(loads).length-cells[first]!.length);
 const keys=omitted.model().meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part.split(".")[1]));
 expect(keys.some(x=>x!==undefined&&cells[first]!.includes(x))).toBe(false);
});
