import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,northwestHousingCards,drawNorthwestHousing,drawNorthwestHousingOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawKirovaOrangeCorner,kirovaOrangeEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kirova-orange-corner";
const area=(a:number,b:number,c:number,d:number,e:number,f:number)=>Math.abs((c-a)*(f-b)-(d-b)*(e-a))/2;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
describe("publicly seen orange corner on Kirova",()=>{
 it("binds two real source parts and preserves the signed roof projection at every LOD",()=>{
  const shell=northwestHousing[e.id]!;
  expect(shell.source).toEqual(e.source.map(([t,r])=>[t,r,e.id,6]));
  expect(shell.bounds).toEqual([43.174,571.854,63.803,591.887]);
  expect(new Set(e.stations).size).toBe(3);
  expect(northwestHousingCards.filter(v=>v.id.endsWith(e.id))).toHaveLength(1);
  const old=shell.tops.reduce((s,[,a,b,c,d,e,f])=>s+area(a!,b!,c!,d!,e!,f!),0);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);expect(drawKirovaOrangeCorner(s,e.id,shell,[0,0])).toBe(true);
   const p=s.model(),all=p.meshes.flatMap(m=>m.surfaces??[]);
   let projected=0,stitch=0,hi=-Infinity;
   for(const m of p.meshes)for(const r of m.surfaces??[]){
    if(!r.part.endsWith(".roof")&&!r.part.endsWith(".roof-clip-stitch"))continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const x=m.indices[i]!*3,y=m.indices[i+1]!*3,z=m.indices[i+2]!*3,v=m.positions;
     const a=area(v[x]!,v[x+2]!,v[y]!,v[y+2]!,v[z]!,v[z+2]!);
     if(r.part.endsWith(".roof"))projected+=a;else stitch+=a;
     hi=Math.max(hi,v[x+1]!,v[y+1]!,v[z+1]!);
    }
   }
   expect(projected).toBeCloseTo(old,3);
   expect(stitch).toBeCloseTo(e.addedCapM2,3);
   expect(hi).toBeCloseTo(e.peakM,5);
   expect(all.some(q=>q.part.endsWith(".front-clip-stitch"))).toBe(true);
   expect(all.some(q=>q.part.endsWith(".rear-clip-stitch"))).toBe(true);
   expect(all.some(q=>/\.wall(1|11)(\.|$)/.test(q.part))).toBe(false);
   expect(all.some(q=>q.part.endsWith(".entrance-cover"))).toBe(true);
   expect(all.filter(q=>/\.window\d+$/.test(q.part))).toHaveLength(lod==="far"?0:5);
  }
 });
 it("replaces only the matching geometry in its detailed game cell and preserves the flat plan",()=>{
  const s=new Survey("mid"),o=new Survey("far"),g=northwestHousing[e.id]!;
  drawNorthwestHousing(s,g.owner);drawNorthwestHousingOverview(o);
  expect(parts(s).filter(q=>q.part.includes("kirova.orange-corner.b"+e.id)).some(q=>q.part.endsWith("entry-door"))).toBe(true);
  expect(parts(o).filter(q=>q.part.includes(".b"+e.id+".")).map(q=>q.part)).toEqual(["kondratovo.archive.northwest.b"+e.id+".roof"]);
 });
});
