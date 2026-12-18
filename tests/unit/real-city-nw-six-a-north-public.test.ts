import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawHouse} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/house-drawing";
import {houseSixA,placeSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-6a.json";
import {sixARoofSurvey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/vertical-survey";
import {sixANorthEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/six-a-north-public";

const old={key:"karlmarx6a",style:"ochre" as const,overlappingExteriorParts:true,
 levels:(p:{height:number})=>Math.max(1,Math.round(p.height/3)),roofSurvey:sixARoofSurvey};
type Model=ReturnType<Survey["model"]>;
const packs=(m:Model)=>m.meshes.flatMap(q=>(q.surfaces??[]).map(s=>({id:s.part,positions:q.positions,indices:q.indices,
  start:s.firstIndex,count:s.indexCount,material:q.material})));
const ids=(m:Model)=>new Set(packs(m).map(x=>x.id));
/** A small, order-independent coordinate digest, not a count: catch hidden shifts in the
 * four doors, actual roof vertices, all other walls, and the previous retail reconstruction. */
function digest(m:Model,select:(id:string)=>boolean) {
 const d=new Map<string,number[]>();for(const q of packs(m))if(select(q.id)){
  const key=q.id+":"+q.material;let points=d.get(key);if(!points){points=[];d.set(key,points);}
  for(let i=q.start;i<q.start+q.count;i++){const j=3*q.indices[i]!;points.push(q.positions[j]!,q.positions[j+1]!,q.positions[j+2]!);}}
 return [...d].sort(([ka],[kb])=>ka.localeCompare(kb));
}
const root="karlmarx6a.105877677.facade.0.";
const target=(s:string)=>sixANorthEvidence.exposedEdges.some(e=>s.startsWith(root+e+"."));
const lods=["near","mid","far"] as const;
describe("Kondratovo 6A northern street survey",()=>{
 it("describes seven true exterior edges and three distinct stations while keeping the low hidden part provisional",()=>{
  expect(new Set(sixANorthEvidence.exposedEdges).size).toBe(7);
  expect(new Set(sixANorthEvidence.publicStations).size).toBe(3);
  expect(sixANorthEvidence.limitations).toMatch(/Ground row/);
  const a=source.parts.find(p=>p.id===sixANorthEvidence.part)!;
  for(const i of sixANorthEvidence.exposedEdges)expect(a.rings[0]![i+1]).toBeDefined();
 });
 for(const lod of lods)it(lod+" replaces only confirmed northern rows, preserving the layout, doors, prior east storefront and separate archive edition",()=>{
  const existing=new Survey(lod),current=new Survey(lod);
  drawHouse(existing,source,old,false,"panorama");const f=placeSixA(current,"panorama");
  const x=existing.model(),y=current.model(),set=ids(y);
  expect(f).toMatchObject({sourceParts:7,doors:4,renderedRoofMaxM:33});
  expect(digest(y,k=>!target(k))).toEqual(digest(x,k=>!target(k)));
  for(const edge of sixANorthEvidence.exposedEdges){
   expect(set).toContain(root+edge+".northMeasured.masonry");
   expect([...set].some(k=>k.startsWith(root+edge+".northMeasured.open."))).toBe(true);
   const upper=[...set].filter(k=>k.startsWith(root+edge+".bay.")&&Number(k.split(".")[7])>=4);
   expect(upper).toHaveLength(0);
  }
  expect([...set].some(k=>k.startsWith(root+"6.bay.")&&k.includes(".0."))).toBe(true);
  expect([...set].filter(k=>k.startsWith(root+"4.northMeasured.open.0.5.pane."))).toHaveLength(lod==="far"?3:7);
  expect([...set].filter(k=>k.startsWith(root+"4.northMeasured.open.1.5.pane."))).toHaveLength(1);
  expect([...set].filter(k=>k.startsWith(root+"15.northMeasured.open.0.2.pane."))).toHaveLength(lod==="far"?3:4);
  expect([...set].some(k=>k.startsWith(root+"4.northMeasured.open.0.1."))).toBe(false);
  const historical=new Survey(lod),base=new Survey(lod);placeSixA(historical,"archive");drawHouse(base,source,old,false,"archive");
  expect(digest(historical.model(),()=>true)).toEqual(digest(base.model(),()=>true));
  const card=houseSixA.build({lod,heightMode:"panorama"});expect([...ids(card)].filter(k=>k.includes(".northMeasured.")).sort())
    .toEqual([...set].filter(k=>k.includes(".northMeasured.")).sort());
 });
});
