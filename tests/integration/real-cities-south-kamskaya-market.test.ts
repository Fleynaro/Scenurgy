import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,northwestHousingCards,drawNorthwestHousing,drawNorthwestHousingOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawSouthKamskayaMarket,southKamskayaMarketEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/south-kamskaya-market";
const area=(a:number,b:number,c:number,d:number,e:number,f:number)=>Math.abs((c-a)*(f-b)-(d-b)*(e-a))/2;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
describe("photo-confirmed south Kamskaya market and transit waiting bay",()=>{
 it("binds the signed shell and retains its exact roof projection and height at each LOD",()=>{
  const shell=northwestHousing[e.id]!;
  expect(shell.source).toEqual([[e.tile,e.row,e.id,3]]);
  expect(shell.bounds).toEqual([54.282,615.69,66.659,633.145]);
  expect(new Set(e.stations).size).toBe(3);
  expect(northwestHousingCards.filter(v=>v.id.endsWith(e.id))).toHaveLength(1);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);expect(drawSouthKamskayaMarket(s,e.id,shell,[0,0])).toBe(true);
   const p=s.model(),all=p.meshes.flatMap(m=>m.surfaces??[]);
   let projected=0;
   for(const m of p.meshes)for(const r of m.surfaces??[]){
    if(!r.part.endsWith(".roof"))continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const x=m.indices[i]!*3,y=m.indices[i+1]!*3,z=m.indices[i+2]!*3,v=m.positions;
     expect(v[x+1]).toBe(3);expect(v[y+1]).toBe(3);expect(v[z+1]).toBe(3);
     projected+=area(v[x]!,v[x+2]!,v[y]!,v[y+2]!,v[z]!,v[z+2]!);
    }
   }
   expect(projected).toBeCloseTo(shell.tops.reduce((s,[,a,b,c,d,e,f])=>s+area(a!,b!,c!,d!,e!,f!),0),3);
   expect(all.some(q=>q.part.endsWith(".shelter-back"))).toBe(true);
   expect(all.some(q=>q.part.endsWith(".bench-seat"))).toBe(true);
   expect(all.some(q=>q.part.endsWith(".transit-name"))).toBe(lod==="near");
   expect(all.some(q=>q.part.endsWith(".door-glass"))).toBe(lod!=="far");
  }
 });
 it("makes a true recessed waiting surface inside the wall plane, not a painted window",()=>{
  const shell=northwestHousing[e.id]!,seg=shell.walls[e.frontWall]!;
  const x=seg[2]!,z=seg[3]!,dx=seg[4]!-x,dz=seg[5]!-z,len=Math.hypot(dx,dz);
  const orient=(a:number,b:number)=>((a-x)*dz-(b-z)*dx)/len;
  const s=new Survey("near");drawSouthKamskayaMarket(s,e.id,shell,[0,0]);
  const walls=s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.endsWith(".shelter-back")).flatMap(r=>
   Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>orient(m.positions[i*3]!,m.positions[i*3+2]!))));
  expect(walls.length).toBeGreaterThan(0);
  for(const v of walls)expect(v).toBeCloseTo(-e.recessM,4);
  const transit=parts(s).filter(q=>q.part.endsWith(".transit-name"));
  expect(transit.length).toBeGreaterThan(0);
  expect(transit.reduce((a,b)=>a+b.indexCount,0)).toBeLessThan(800);
 });
 it("streams the dedicated facade in its real cell without replacing its archive overview",()=>{
  const shell=northwestHousing[e.id]!,s=new Survey("mid"),plan=new Survey("far");
  drawNorthwestHousing(s,shell.owner);drawNorthwestHousingOverview(plan);
  expect(parts(s).filter(r=>r.part.includes("south-kamskaya.market.b"+e.id)).some(r=>r.part.endsWith(".entry-door"))).toBe(true);
  expect(parts(plan).filter(r=>r.part.includes(".b"+e.id+".")).map(r=>r.part)).toEqual(["kondratovo.archive.northwest.b"+e.id+".roof"]);
 });
});
