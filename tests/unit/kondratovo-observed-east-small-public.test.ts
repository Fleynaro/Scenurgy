import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as service} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g6981279280";
import {owner as shelter} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g6984818400";
import {eastSmallPublicEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-east-small-public";

const capture=(part:typeof service,mode:"panorama"|"archive",lod:"near"|"mid"|"far",base=lod)=>{
 const s=new Survey(lod,base),facts=part.place(s,mode);return s.model(facts);
};
const roof=(m:ReturnType<typeof capture>)=>m.meshes.flatMap(v=>(v.surfaces??[]).filter(r=>r.part.endsWith(".0.roof")).flatMap(r=>
 Array.from(v.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>Array.from(v.positions.slice(3*i,3*i+3)))));
describe("east Kondratovo two independent source fixtures",()=>{
 it("uses the immutable original roof coordinates and heights in every view",()=>{
  for(const p of [service,shelter]){
   const exact=capture(p,"archive","near"),r=roof(exact);
   expect(r).toHaveLength(18);
   for(const lod of ["near","mid","far"] as const)expect(roof(capture(p,"panorama",lod))).toEqual(r);
  }
  expect(eastSmallPublicEvidence.shelter.stations).toHaveLength(2);
 });
 it("shows a real open shelter, preserving the separate solid archive view",()=>{
  const north=capture(shelter,"panorama","near"),before=capture(shelter,"archive","near");
  const tags=north.meshes.flatMap(v=>v.surfaces??[]).map(r=>r.part);
  expect(tags.some(t=>t.includes(".seat.base"))).toBe(true);
  expect(tags.some(t=>t.includes(".clear-rear"))).toBe(true);
  expect(tags.some(t=>t.includes(".wall0."))).toBe(false);
  const glazing=north.meshes.find(m=>m.material==="real-cities:transitClearGlazing")!;
  expect(glazing.opacity).toBe(.24);expect(glazing.indices.length).toBe(18);
  expect(before.meshes.some(m=>m.opacity!==undefined)).toBe(false);
  expect(before.meshes.flatMap(v=>v.surfaces??[]).filter(r=>r.part.includes(".wall0."))).toHaveLength(4);
  expect(measure(north).triangles).toBeGreaterThan(30);
 });
 it("draws only the visible joint on the service block, never an imagined storefront",()=>{
  const m=capture(service,"panorama","near"),ranges=m.meshes.flatMap(v=>v.surfaces??[]);
  expect(ranges.filter(r=>r.part.includes(".blue-join."))).toHaveLength(1);
  expect(ranges.some(r=>/door|window/i.test(r.part))).toBe(false);
  const t=(l:"near"|"mid"|"far",base=l)=>[service,shelter].map(p=>measure(capture(p,"panorama",l,base)).triangles).reduce((a,b)=>a+b,0);
  const ts=[t("near"),t("mid"),t("far"),t("near","far")];
  console.info("two east public fixtures Near/Mid/Far/full triangles",ts);
  expect(ts[0]).toBeGreaterThan(ts[1]!);
  expect(ts[1]).toBeGreaterThan(ts[2]!);
  expect(ts[3]).toBeLessThan(280);
 });
});
