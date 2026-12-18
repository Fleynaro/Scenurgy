import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {westDetstvaTimberFront as ev,drawWestDetstvaTimberFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/detstva-west-timber-front";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";

const h=northwestHousing[ev.id]!;
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);

describe("observed west Detstva timber frontage",()=>{
 it("binds the single recorded six metre owner, not the neighbouring possible matches",()=>{
  expect(h.source).toEqual([[ev.sourceTile,ev.sourceRow,ev.id,6]]);
  expect(h.owner).toBe("x3-z15");
  expect(ev.stations).toHaveLength(3);
  const survey=new Survey("near");
  expect(drawWestDetstvaTimberFront(survey,"3115356757",h,[0,0])).toBe(false);
  expect(surfaces(survey)).toHaveLength(0);
  expect(northwestHousingCards.filter(c=>c.id.endsWith(ev.id))).toHaveLength(1);
 });
 it("closes four walls and a true gable inside the unchanged cadastral bounds at every LOD",()=>{
  for(const lod of ["near","mid","far"] as const){
   const survey=new Survey(lod);
   expect(drawWestDetstvaTimberFront(survey,ev.id,h,[0,0])).toBe(true);
   const p=surfaces(survey);
   expect(p.filter(s=>/\.wall\d$/.test(s.part))).toHaveLength(4);
   expect(p.filter(s=>/\.gable\d$/.test(s.part))).toHaveLength(2);
   expect(p.find(s=>s.part.endsWith(".roof"))?.indexCount).toBe(12);
   expect(p.some(s=>s.part.endsWith(".pale-infill"))).toBe(lod!=="far");
   expect(p.some(s=>/window|door|fence/.test(s.part))).toBe(false);
   const pos=survey.model().meshes.flatMap(m=>Array.from(m.positions)),
     axis=(i:number)=>pos.filter((_,k)=>k%3===i),x=axis(0),y=axis(1),z=axis(2);
   expect(pos.every(Number.isFinite)).toBe(true);
   expect(Math.min(...y)).toBe(0);
   expect(Math.max(...y)).toBe(6);
   for(const [a,lo,hi] of [[x,h.bounds[0],h.bounds[2]],[z,h.bounds[1],h.bounds[3]]] as const){
    expect(Math.min(...a)).toBeCloseTo(lo,3);expect(Math.max(...a)).toBeCloseTo(hi,3);
   }
  }
 });
 it("replaces the flat cap only in detail; overview preserves the archive projection",()=>{
  const full=new Survey("near");drawNorthwestHousing(full,h.owner);
  const p=surfaces(full).filter(s=>s.part.includes(".b"+ev.id+"."));
  expect(p.some(s=>s.part.includes("detstva.west-front"))).toBe(true);
  expect(p.some(s=>s.part.includes("archive.northwest"))).toBe(false);
  const top=new Survey("far");drawNorthwestHousingOverview(top);
  const o=surfaces(top).filter(s=>s.part.includes(".b"+ev.id+"."));
  expect(o).toHaveLength(1);expect(o[0]?.part).toBe("kondratovo.archive.northwest.b"+ev.id+".roof");
 });
});
