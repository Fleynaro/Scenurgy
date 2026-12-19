import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKirovaGrayCorner,kirovaGrayCornerEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kirova-gray-corner";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";

const shape=northwestHousing[ev.id]!;
const parts=(q:Survey)=>q.model().meshes.flatMap(m=>m.surfaces??[]);
const points=(s:Survey,k:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.includes(k)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));
const area=(a:readonly number[],b:readonly number[],c:readonly number[])=>Math.abs((b[0]!-a[0]!)*(c[2]!-a[2]!)-(b[2]!-a[2]!)*(c[0]!-a[0]!))/2;
const roofArea=(r:ReturnType<typeof points>)=>r.reduce((n,a,i)=>i%3?n:n+area(a,r[i+1]!,r[i+2]!),0);
describe("Kirova gray corner from the exact archive pair",()=>{
 it("selects both unique registered sections and the existing owner without changing archive overview",async()=>{
  expect(shape.source).toEqual(ev.source.map(([tile,row])=>[tile,row,ev.id,3]));
  expect(shape.owner).toBe("x0-z6");
  expect(ev.stations.length).toBe(2);
  const c=northwestHousingCards.filter(v=>v.id.endsWith(ev.id));expect(c).toHaveLength(1);
  expect((await c[0]!.build({lod:"near"})).meshes.some(m=>m.surfaces?.some(p=>p.part.includes("gray-corner.b"+ev.id)))).toBe(true);
  const s=new Survey("near");drawNorthwestHousing(s,shape.owner);
  expect(parts(s).some(p=>p.part.includes("gray-corner.b"+ev.id))).toBe(true);
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  expect(parts(plan).filter(p=>p.part==="kondratovo.archive.northwest.b"+ev.id+".roof").reduce((n,p)=>n+p.indexCount/3,0)).toBe(shape.tops.length);
 });
 it("bridges only the 4cm interior seam rather than retaining artificial walls",()=>{
  const proj=shape.tops.reduce((s,[y,e,n,E,N,v,P])=>s+area([e!,y!,n!],[E!,y!,N!],[v!,y!,P!]),0);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);expect(drawKirovaGrayCorner(s,ev.id,shape,[0,0])).toBe(true);
   const p=points(s,".roof"),stitch=points(s,"roof-stitch");
   expect(p.every(a=>a[1]===3)).toBe(true);
   expect(roofArea(p)-proj).toBeCloseTo(6.347*.04,3);
   expect(roofArea(stitch)).toBeCloseTo(6.347*.04,3);
   expect(parts(s).filter(a=>/\.wall[17]\./.test(a.part))).toHaveLength(0);
   expect(parts(s).some(a=>a.part.includes("wall-east-stitch"))).toBe(true);
   expect(parts(s).some(a=>a.part.includes("wall-west-stitch"))).toBe(true);
  }
 });
 it("places the door and vent only on the confirmed exterior face and economizes properly by LOD",()=>{
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);drawKirovaGrayCorner(s,ev.id,shape,[0,0]);
   const p=parts(s).filter(v=>v.part.includes("door")||v.part.includes("vent"));
   expect(p.every(r=>r.part.includes(".wall5."))).toBe(true);
   expect(p.filter(r=>r.part.endsWith(".door-leaf"))).toHaveLength(lod==="far"?0:1);
   expect(p.filter(r=>r.part.includes(".vent-blade"))).toHaveLength(lod==="near"?7:0);
  }
 });
});