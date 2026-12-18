import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaWestRow,kamskayaWestRowEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-west-row";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";

const all=kamskayaWestRowEvidence.groups;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const points=(s:Survey,k:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.includes(k)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));
const area=(a:readonly number[],b:readonly number[],c:readonly number[])=>Math.abs((b[0]!-a[0]!)*(c[2]!-a[2]!)-(b[2]!-a[2]!)*(c[0]!-a[0]!))/2;

describe("MapToGame-confirmed Kamskaya #19 and #21",()=>{
 it("selects both full registered layouts exactly once and publishes separate building models",async()=>{
  for(const [id,no,row] of [["105885324","19",1431],["105857809","21",1451]] as const){
   const a=all[id];
   expect(a.address).toBe(no);
   expect(a.source).toEqual([["15/21490/9902",row,id,9]]);
   expect(new Set(a.panoramas).size).toBe(3);
   expect(a.owner).toBe("x0-z5");
   expect(northwestHousing[id]).toEqual(a);
   const child=new Survey("near");drawNorthwestHousing(child,a.owner);
   expect(parts(child).some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof")).toBe(true);
   const card=northwestHousingCards.filter(v=>v.id.endsWith(id));
   expect(card).toHaveLength(1);
   expect(card[0]!.name).toBe("\u041a\u0430\u043c\u0441\u043a\u0430\u044f, "+no);
   expect((await card[0]!.build({lod:"near"})).meshes.some(m=>m.surfaces?.some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof"))).toBe(true);
  }
 });
 it("retains the source cap and projection at all levels of detail and only the roof plan in overview",()=>{
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  for(const [id,a] of Object.entries(all)){
   const sign=a.tops.reduce((s,[y,e,n,E,N,v,P])=>s+area([e!,y!,n!],[E!,y!,N!],[v!,y!,P!]),0);
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);expect(drawKamskayaWestRow(s,id,a,[0,0])).toBe(true);
    const roof=points(s,".roof");
    expect(roof.reduce((n,p,i)=>i%3?n:n+area(p,roof[i+1]!,roof[i+2]!),0)).toBeCloseTo(sign,1);
    expect(Math.max(...roof.map(p=>p[1]))).toBe(9);
    expect(Math.min(...roof.map(p=>p[1]))).toBeCloseTo(a.eave,4);
    expect(parts(s).filter(q=>q.part.endsWith(".door"))).toHaveLength(a.entrances.length);
   }
   expect(parts(plan).filter(q=>q.part==="kondratovo.archive.northwest.b"+id+".roof").reduce((n,q)=>n+q.indexCount/3,0)).toBe(a.tops.length);
  }
 });
 it("places five doors on their actual back walls, reproduces only observed front details, and removes balcony relief in Far",()=>{
  const entranceIds:string[]=[];
  for(const [id,a] of Object.entries(all)){
   const s=new Survey("near"),far=new Survey("far");
   drawKamskayaWestRow(s,id,a,[0,0]);drawKamskayaWestRow(far,id,a,[0,0]);
   for(const e of a.entrances){
    entranceIds.push(e.sourceId);
    expect(e.wall).not.toBe(a.streetWall);
    const vs=points(s,".entry-"+e.sourceId+".door"),mid=(j:0|2)=>(Math.min(...vs.map(v=>v[j]))+Math.max(...vs.map(v=>v[j])))/2;
    expect(Math.hypot(mid(0)-e.onWall[0]!,mid(2)-e.onWall[1]!)).toBeLessThan(.027);
   }
   const balconies=parts(s).filter(p=>p.part.includes(".street-balcony")&&p.part.endsWith(".slab"));
   expect(balconies).toHaveLength(id==="105857809"?4:0);
   const brick=parts(s).filter(p=>p.part.endsWith(".infill"));
   expect(brick.length>0).toBe(id==="105885324");
   expect(parts(far).some(p=>p.part.includes(".street-balcony")||p.part.endsWith(".infill"))).toBe(false);
  }
  expect(entranceIds.sort()).toEqual(["732145","732146","732165","732166","732167"]);
 });
});