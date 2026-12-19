import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaHouse23,kamskayaHouse23Evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-house-23";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
const id="4178889903",a=kamskayaHouse23Evidence.groups[id];
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const points=(s:Survey,k:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.includes(k)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));
const area=(a:readonly number[],b:readonly number[],c:readonly number[])=>Math.abs((b[0]!-a[0]!)*(c[2]!-a[2]!)-(b[2]!-a[2]!)*(c[0]!-a[0]!))/2;
describe("Kamskaya no. 23 uses photo massing over the immutable native footprint",()=>{
 it("binds a single real house model and integrates it into its true game cell",async()=>{
  expect(a.source).toEqual([["15/21490/9901",1176,id,3]]);
  expect(a.bounds).toEqual([22.228,626.48,39.048,643.022]);expect(a.owner).toBe("x0-z6");
  expect(northwestHousing[id]).toEqual(a);
  expect(new Set(a.panoramas).size).toBe(2);
  expect(a.heightEvidence.mode).toBe("photo-estimate");
  expect(a.heightEvidence.poseHeightsMeasured).toBe(false);
  expect(a.heightEvidence.reconstructedM).toEqual([8.04,8.135]);
  const s=new Survey("near");drawNorthwestHousing(s,a.owner);
  expect(parts(s).some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof")).toBe(true);
  const c=northwestHousingCards.filter(v=>v.id.endsWith(id));expect(c).toHaveLength(1);
  expect(c[0]!.name).toBe("\u041a\u0430\u043c\u0441\u043a\u0430\u044f, 23");
  expect((await c[0]!.build({lod:"near"})).meshes.some(m=>m.surfaces?.some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof"))).toBe(true);
 });
 it("keeps all source roof projections while separating estimate from the signed archive cap",()=>{
  const proj=a.tops.reduce((s,[y,e,n,E,N,v,P])=>s+area([e!,y!,n!],[E!,y!,N!],[v!,y!,P!]),0);
  expect(a.tops.every(t=>t[0]===3)).toBe(true);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);expect(drawKamskayaHouse23(s,id,a,[0,0])).toBe(true);
   const p=points(s,".roof");
   expect(p.reduce((n,a,i)=>i%3?n:n+area(a,p[i+1]!,p[i+2]!),0)).toBeCloseTo(proj,1);
   expect(Math.max(...p.map(v=>v[1]))).toBeCloseTo(8.1,4);
   expect(Math.min(...p.map(v=>v[1]))).toBeCloseTo(5.15,4);
  }
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  expect(parts(plan).filter(q=>q.part==="kondratovo.archive.northwest.b"+id+".roof").reduce((n,q)=>n+q.indexCount/3,0)).toBe(a.tops.length);
 });
 it("builds a real recessed loggia, not a projected door or speculative detail in the rear",()=>{
  const s=new Survey("near"),far=new Survey("far");drawKamskayaHouse23(s,id,a,[0,0]);drawKamskayaHouse23(far,id,a,[0,0]);
  const [,,x,z,X,Z]=a.walls[a.streetWall]!,dy=Z!-z!,dx=X!-x!,len=Math.hypot(dx,dy);
  for(const p of points(s,".recessed-back"))expect((dy*(p[0]-x!)-dx*(p[2]-z!))/len).toBeCloseTo(-.8,4);
  expect(parts(s).some(p=>p.part.includes(".door"))).toBe(false);
  expect(parts(s).some(p=>p.part.includes(".rail-post"))).toBe(true);
  expect(parts(far).some(p=>p.part.includes(".rail-post"))).toBe(false);
 });
});