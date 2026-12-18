import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaNorthPair,kamskayaNorthPairEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-north-pair";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";

const all=kamskayaNorthPairEvidence.groups;type Id=keyof typeof all;
const ids=Object.keys(all) as Id[];
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const points=(s:Survey,k:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.includes(k)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)));
const area=(a:readonly number[],b:readonly number[],c:readonly number[])=>Math.abs((b[0]!-a[0]!)*(c[2]!-a[2]!)-(b[2]!-a[2]!)*(c[0]!-a[0]!))/2;

describe("MapToGame-confirmed Kamskaya #10A and #12",()=>{
 it("ties every standalone model to one whole native source owner, physically registered walls, and distinct panorama stations",async()=>{
  for(const id of ids){
   const a=all[id],small=id==="105881015";
   expect(a.source).toEqual([["15/21490/9902",small?1428:1435,id,6]]);
   expect(a.address).toBe(small?"10А":"12");
   expect(new Set(a.panoramas).size).toBe(small?2:3);
   expect(new Set(Object.values(a.wallMap)).size).toBe(a.walls.length);
   expect(northwestHousing[id]).toEqual(a);
   const child=new Survey("near");drawNorthwestHousing(child,a.owner);
   expect(parts(child).some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof")).toBe(true);
   const cards=northwestHousingCards.filter(v=>v.id.endsWith(id));expect(cards).toHaveLength(1);
   expect(cards[0]!.name).toBe("Камская, "+a.address);
   const standalone=await cards[0]!.build({lod:"near"});
   expect(standalone.meshes.some(m=>m.surfaces?.some(p=>p.part==="kondratovo.kamskaya.b"+id+".roof"))).toBe(true);
  }
 });
 it("keeps all source envelope projections and caps at every LOD, with the original archive cap in overview",()=>{
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  for(const id of ids){
   const a=all[id],small=id==="105881015";
   const sign=a.tops.reduce((s,[y,e,n,E,N,v,P])=>s+area([e!,y!,n!],[E!,y!,N!],[v!,y!,P!]),0);
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);expect(drawKamskayaNorthPair(s,id,a,[0,0])).toBe(true);
    const roof=points(s,".roof");
    const proj=roof.reduce((n,p,i)=>i%3?n:n+area(p,roof[i+1]!,roof[i+2]!),0);
    expect(proj).toBeCloseTo(sign,1);
    expect(Math.max(...roof.map(p=>p[1]))).toBe(6);
    expect(Math.min(...roof.map(p=>p[1]))).toBeCloseTo(a.eave,4);
   }
   expect(parts(plan).filter(q=>q.part==="kondratovo.archive.northwest.b"+id+".roof").reduce((n,q)=>n+q.indexCount/3,0)).toBe(a.tops.length);
  }
 });
 it("uses the only source entrance on #10A and does not invent an entrance for #12",()=>{
  const id="105881015",a=all[id],b=all["105877334"],s=new Survey("near"),q=new Survey("near");
  const e=a.entrances[0]!;
  expect(e.sourceId).toBe("2224255");
  expect(e.wallDistanceM).toBeCloseTo(.086,3);
  expect(e.wall).toBe(a.wallMap["2"]);
  expect(b.entrances).toHaveLength(0);
  drawKamskayaNorthPair(s,id,a,[0,0]);drawKamskayaNorthPair(q,"105877334",b,[0,0]);
  const vs=points(s,".entry-door"),mid=(j:0|2)=>(Math.min(...vs.map(v=>v[j]))+Math.max(...vs.map(v=>v[j])))/2;
  expect(Math.hypot(mid(0)-e.onWall[0]!,mid(2)-e.onWall[1]!)).toBeLessThan(.027);
  expect(parts(s).some(p=>p.part.includes("canopy-soffit"))).toBe(true);
  expect(parts(q).some(p=>p.part.includes("balcony-face"))).toBe(true);
  expect(parts(q).some(p=>p.part.includes("door")||p.part.includes("entry"))).toBe(false);
 });
});
