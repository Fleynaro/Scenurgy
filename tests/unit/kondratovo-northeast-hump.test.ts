import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import near from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z2.json";
import {drawNortheastKamskayaHump as draw,kamskayaSpeedTable as t} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northeast-kamskaya-hump";
const road=near.tiles.flatMap(x=>x.streets as unknown as {id:string;lines?:number[][][]}[]).filter(f=>f.id===t.roadId).flatMap(f=>f.lines??[]);
const distance=(e:number,n:number)=>{
 let min=Infinity;
 for(const l of road)for(let i=1;i<l.length;i++){
  const p=l[i-1]!,q=l[i]!,x=p[0]!/100,z=p[1]!/100,dx=q[0]!/100-x,dz=q[1]!/100-z;
  const u=Math.max(0,Math.min(1,((e-x)*dx+(n-z)*dz)/(dx*dx+dz*dz)));
  if(Number.isFinite(u))min=Math.min(min,Math.hypot(e-x-u*dx,n-z-u*dz));
 }
 return min;
};
describe("Kamskaya speed table public geometry",()=>{
 it("lies in a single game cell, inside the original unchanged through carriageway",()=>{
  expect(distance(...t.center)).toBeLessThan(.10);
  expect(t.nearWitness).not.toEqual(t.reverseWitness);
  const s=new Survey("near");expect(draw(s,t.cell)).toBe(1);
  const other=new Survey("near");expect(draw(other,"x2-z1")).toBe(0);
  expect(other.model().meshes).toHaveLength(0);
  for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   const e=m.positions[i]!,n=m.positions[i+2]!;
   expect(distance(e,n)).toBeLessThan(3.55);
   expect(Math.floor(e/96)).toBe(2);expect(Math.floor(n/96)).toBe(2);
  }
 });
 it("keeps the same asphalt slopes and the two staggered faded bands in all LODs",()=>{
  for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod);draw(d);
   const model=d.model(),h:number[]=[],raised:number[]=[];
   const marks=new Set<string>();
   for(const m of model.meshes)for(const r of m.surfaces??[]){
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
     const y=m.positions[m.indices[i]!*3+1]!;
     if(r.part.endsWith(".asphalt"))h.push(y);else{raised.push(y);marks.add(r.part);}
    }
   }
   expect(Math.min(...h)).toBeCloseTo(t.datum,5);expect(Math.max(...h)).toBeCloseTo(t.datum+t.heightApproxM,5);
   expect(raised.length/9).toBe(36);
   expect(Math.min(...raised)).toBeGreaterThan(t.datum+.004);
   expect(Math.max(...raised)).toBeLessThan(t.datum+t.heightApproxM+.006);
   expect(marks).toEqual(new Set([t.id+".northChecks",t.id+".southChecks"]));
  }
 });
});
