import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaSouthFrontage,southKamskayaFrontageEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-south-frontages";
import {kamskayaSouthGapEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-south-gap";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";

const lods=["near","mid","far"] as const;
const groups=kamskayaSouthGapEvidence.groups;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const points=(s:Survey,part:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(p=>p.part.endsWith(part)).flatMap(p=>Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]].map(n=>Math.round(n!*1000)))));

describe("photograph-backed facades on four already-loaded south Kamskaya owners",()=>{
 it("ties every owner to local panorama observations and the existing archive row",()=>{
  expect(southKamskayaFrontageEvidence.map(q=>q.id)).toEqual(Object.keys(groups));
  for(const p of southKamskayaFrontageEvidence){
   expect(groups[p.id].source[0]).toEqual(["15/21490/9902",p.row,p.id,groups[p.id].tops[0]![0]]);
   expect(new Set(p.stations).size).toBeGreaterThanOrEqual(2);
  }
 });
 it("preserves each complete original roof projection, exact elevation, and unchanged plan renderer at every LOD",()=>{
  for(const p of southKamskayaFrontageEvidence){
   const g=groups[p.id];
   const tris=g.tops.flatMap(([y,a,z,b,Z,c,C])=>[[a,y,z],[b,y,Z],[c,y,C]]).map(v=>v.map(n=>Math.round(n!*1000)));
   for(const lod of lods){
    const s=new Survey(lod);
    expect(drawKamskayaSouthFrontage(s,p.id,g,[0,0])).toBe(true);
    expect(points(s,".roof").map(String).sort()).toEqual(tris.map(String).sort());
    const all=s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));
    expect(Math.max(...all)).toBe(g.tops[0]![0]);
    expect(Math.min(...all)).toBe(0);
   }
  }
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  for(const p of southKamskayaFrontageEvidence)
   expect(parts(plan).filter(q=>q.part==="kondratovo.archive.northwest.b"+p.id+".roof").reduce((n,q)=>n+q.indexCount/3,0)).toBe(groups[p.id].tops.length);
 });
 it("uses the four existing unique cards in the same cells and never redraws an old wall or road",async()=>{
  for(const p of southKamskayaFrontageEvidence){
   const g=groups[p.id],s=new Survey("near");
   drawNorthwestHousing(s,g.owner);
   expect(parts(s).some(q=>q.part.includes("kondratovo.kamskaya.")&&q.part.includes(".b"+p.id+".wall"))).toBe(true);
   expect(parts(s).some(q=>q.part.includes("archive.northwest.b"+p.id))).toBe(false);
   const other=new Survey("near");drawNorthwestHousing(other,"x1-z2");
   expect(parts(other).some(q=>q.part.includes(".b"+p.id+"."))).toBe(false);
   const candidates=northwestHousingCards.filter(v=>v.id.endsWith(p.id));expect(candidates).toHaveLength(1);
   const built=await candidates[0]!.build({lod:"near"});
   expect(built.meshes.flatMap(m=>m.surfaces??[]).some(q=>q.part.includes(".b"+p.id+".wall"))).toBe(true);
  }
 });
 it("distinguishes visible entrance geometry from unknown access and reduces only small glazing at range",()=>{
  const counts:number[]=[];
  for(const lod of lods){
   const s=new Survey(lod),id="5650956557";
   drawKamskayaSouthFrontage(s,id,groups[id],[0,0]);
   counts.push(s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0));
   expect(parts(s).some(p=>p.part.includes("entrance")||p.part.includes(".entry"))).toBe(false);
   expect(parts(s).some(p=>p.part.includes(lod==="far"?"glazed-stack":"loggia0-0.pane"))).toBe(true);
   expect(parts(s).some(p=>p.part.includes("loggia0-0.mullion"))).toBe(lod==="near");
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(2600);
  for(const id of ["105885972","6064055209","4335168960"] as const){
   const s=new Survey("near");drawKamskayaSouthFrontage(s,id,groups[id],[0,0]);
   expect(parts(s).some(p=>p.part.includes(".entry.pane")||p.part.includes(".door.pane"))).toBe(id!=="4335168960");
  }
 });
});
