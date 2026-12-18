import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {residentialThree as house} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/residential-three";
import {threeEasternCourtEvidence as proof} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/residential-three-eastern-court";
import porch from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-three-east-court/source.json";

const model=(lod:"near"|"mid"|"far",mode:"panorama"|"archive"="panorama")=>{
 const s=new Survey(lod), facts=house.place(s,mode);return {model:s.model(),facts};
};
const parts=(x:ReturnType<Survey["model"]>,r:RegExp)=>x.meshes.flatMap(
 m=>(m.surfaces??[]).filter(s=>r.test(s.part)).map(s=>({m,s})));
const tri=(x:ReturnType<Survey["model"]>)=>x.meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("No. 3 observed east court facade",()=>{
 it("continues the same archive edge sequence and exactly preserves the three selected door axes",()=>{
  const {model:n,facts}=model("near");
  expect(proof.sourceWalls).toHaveLength(13);
  expect(facts.exactWallEdges).toBe(98);
  expect(facts.archiveRoofMaxM).toBe(15);
  expect(parts(n,/\.mappedEntrance$/)).toHaveLength(6);
  for(const p of proof.portalAnchors){
   const existing=porch.porchApproaches.find(o=>o.entrance===p.id)!;
   expect(existing.edge).toBe(p.edge);expect(existing.atM).toBeCloseTo(p.u,3);
  }
  expect(parts(n,/observedPorchCap/)).toHaveLength(2);
  expect(new Set(parts(n, /redPrecast/).map(x=>x.m.stock))).toEqual(new Set(["plaster"]));
 });
 it("closes every balcony into the native exterior via attached soffits on the original ring",()=>{
  const n=model("near").model;
  for(const edge of [88,92]){
   const rows=parts(n,new RegExp("matchedEastCourtGallery\\."+edge+"\\."));
   expect(rows.filter(v=>v.s.part.includes("attachedSoffit"))).toHaveLength(20);
   expect(rows.filter(v=>v.s.part.includes("attachedCover"))).toHaveLength(20);
  }
  expect(parts(n,/yellowLine\./u)).toHaveLength(11);
 });
 it("simplifies Far, preserves archive-only comparison, and matches the owner card",async()=>{
  const near=model("near").model, mid=model("mid").model, far=model("far").model;
  expect(tri(near)).toBeGreaterThan(tri(mid));expect(tri(mid)).toBeGreaterThan(tri(far));
  expect(parts(far,/matchedEastCourtGallery|yellowLine\./)).toHaveLength(0);
  expect(parts(far,/flatLoggiaApron/)).toHaveLength(8);
  expect(parts(model("near","archive").model,/matchedEastCourt/)).toHaveLength(0);
  const card=await house.card.build({lod:"near"});
  expect(parts(card,/matchedEastCourtGallery/).length).toBe(parts(near,/matchedEastCourtGallery/).length);
 });
});
