import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {shkolnayaEdgeEntrances,drawShkolnayaEdgeApproaches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-edge";
import {shkolnayaPaintedEntries as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-painted-entries";

const model=(lod:"near"|"mid"|"far",base=lod,detail=true)=>{
 const s=new Survey(lod,base);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};
const parts=(m:ReturnType<typeof model>)=>m.meshes.flatMap(v=>v.surfaces??[]);

describe("documented northwestern Shkolnaya paint and vestibules",()=>{
 it("binds only original edge 2, with the three existing archive entries and exact source roof",()=>{
  expect(ownerCell(e.owner)).toBe("x12-z12");
  expect(modelReceipts[e.owner].map(p=>[p.src.index,p.h])).toEqual([[1313,27]]);
  const a=model("near"),roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(a)).toEqual(roofs(model("near","near",false)));
  const entries=shkolnayaEdgeEntrances.filter(x=>x.group===e.owner);
  expect(new Set(entries.map(q=>q.id))).toEqual(new Set(e.entries));
  const links=new Survey("near");drawShkolnayaEdgeApproaches(links);
  for(const x of entries){
   expect(x.walk).toBe("5912672");
   expect(parts(a).some(q=>q.part.endsWith(".entry."+x.id+".canopy"))).toBe(true);
   expect(parts(a).some(q=>q.part.includes(".facade.2.paintedEntries.shaft-"+x.id+".opening"))).toBe(true);
   expect(parts(links.model()).some(q=>q.part.endsWith(".entrance-path."+x.id))).toBe(true);
  }
  expect(parts(a).some(q=>q.part.includes(".facade.0.silverCourt."))).toBe(true);
 });
 it("keeps all three irregular paint fields and exact glazed bays through LOD",()=>{
  const counts=[];
  for(const mode of ["near","mid","far"] as const){
   const f=parts(model(mode)).filter(q=>q.part.includes(".paintedEntries."));
   expect(f.every(q=>q.part.includes(".facade.2."))).toBe(true);
   for(const x of e.entries)expect(f.some(q=>q.part.includes(".shaft-"+x+".mural-"))).toBe(true);
   expect(f.some(q=>q.partType==="real-cities:paintedEntryLoggiaGlazing")).toBe(true);
   expect(f.filter(q=>q.partType==="real-cities:paintedEntryVestibuleGlazing")).toHaveLength(mode==="far"?0:3);
   counts.push(f.reduce((n,q)=>n+q.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(2600);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
