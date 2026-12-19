import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaBlueTimber,kamskayaBlueTimberEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-blue-timber";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
const id="1580452604",a=kamskayaBlueTimberEvidence.groups[id];
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const points=(s:Survey,k:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.includes(k)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));
const area=(a:readonly number[],b:readonly number[],c:readonly number[])=>Math.abs((b[0]!-a[0]!)*(c[2]!-a[2]!)-(b[2]!-a[2]!)*(c[0]!-a[0]!))/2;
describe("Kamskaya blue house: photo-relative profile within the one exact source footprint",()=>{
 it("binds two capture dates to one native plan with no asserted archival heights or house number",async()=>{
  expect(a.source).toEqual([["15/21490/9901",1175,id,0]]);
  expect(a.bounds).toEqual([21.911,642.387,35.557,657.621]);expect(a.owner).toBe("x0-z6");
  expect(a.views.map(q=>q[0]!.toString().split("_").at(-1))).toEqual(["1759222542","1759222545","1758789223"]);
  expect(a.heightType).toBe("relative-photo-estimate");
  expect(a.ridgeRayProximityM).toBeLessThan(1.0);
  expect(a.tops).toHaveLength(0);expect(a.walls).toHaveLength(0);
  expect(northwestHousing[id]).toEqual(a);
  const c=northwestHousingCards.filter(v=>v.id.endsWith(id));expect(c).toHaveLength(1);
  expect((await c[0]!.build({lod:"near"})).meshes.some(m=>m.surfaces?.some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof"))).toBe(true);
  const s=new Survey("near");drawNorthwestHousing(s,a.owner);
  expect(parts(s).some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof")).toBe(true);
 });
 it("fits separate gable and lower outshot inside the single parcel projection at every LOD",()=>{
  const proj=a.plans.reduce((s,[x,z,e,n,E,N])=>s+area([x!,0,z!],[e!,0,n!],[E!,0,N!]),0);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);expect(drawKamskayaBlueTimber(s,id,a,[0,0])).toBe(true);
   const p=points(s,".roof");
   expect(p.reduce((n,a,i)=>i%3?n:n+area(a,p[i+1]!,p[i+2]!),0)).toBeCloseTo(proj,1);
   expect(Math.max(...p.map(v=>v[1]))).toBeCloseTo(6.26,4);
   expect(Math.min(...p.map(v=>v[1]))).toBeCloseTo(2.52,4);
   expect(parts(s).some(p=>p.part.endsWith(".outshot-join"))).toBe(true);
  }
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  expect(parts(plan).filter(q=>q.part==="kondratovo.archive.northwest.b"+id+".plan").reduce((n,q)=>n+q.indexCount/3,0)).toBe(a.plans.length);
  expect(parts(plan).some(x=>x.part==="kondratovo.kamskaya.b"+id+".roof")).toBe(false);
 });
 it("paints the two confirmed street windows without decorating obscured access",()=>{
  const s=new Survey("near"),far=new Survey("far");drawKamskayaBlueTimber(s,id,a,[0,0]);drawKamskayaBlueTimber(far,id,a,[0,0]);
  expect(parts(s).filter(p=>p.part.includes(".street-gable.sash")&&p.part.endsWith(".pane"))).toHaveLength(2);
  const [x,z]=a.facade[0]!,[X,Z]=a.facade[2]!;
  const depth=([e,,n]:readonly number[])=>((Z!-z!)*(e!-x!)-(X!-x!)*(n!-z!))/Math.hypot(X!-x!,Z!-z!);
  for(const j of [0,1]){
   const trim=points(s,".street-gable.trim"+j),pane=points(s,".street-gable.sash"+j+".pane");
   expect(trim.length).toBeGreaterThan(0);expect(pane.length).toBeGreaterThan(0);
   expect(Math.min(...pane.map(depth))-Math.max(...trim.map(depth))).toBeGreaterThan(.01);
  }
  expect(parts(s).some(p=>p.part.includes(".door"))).toBe(false);
  expect(parts(far).some(p=>p.part.includes(".sash"))).toBe(false);
 });
});