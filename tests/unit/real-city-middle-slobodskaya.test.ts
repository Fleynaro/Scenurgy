import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {middleSlobodskayaEvidence as receipt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/middle-slobodskaya-evidence";
import {placeReviewedCentralPublicFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/reviewed-street-front";
import {centralPublicVergesSource as street,centralPublicVergeCells as cells,drawCentralPublicVerges as verge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-public-verges";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]),size=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Middle Slobodskaya four independent observed frontages",()=>{
 it("adds four distinctive silhouettes on original owners, not new footprints or fills on unrelated facades",()=>{
  const distinctive={1580402994:".raisedLanding",1580403014:".observedWarmRedGarage",1580403154:".observedAtticOpen",1580403424:".visibleLongEave"} as const;
  expect(Object.keys(receipt).sort()).toEqual(Object.keys(distinctive).sort());
  for(const [id,p] of Object.entries(receipt)){
   const front=new Survey("near"),raw=new Survey("near"),far=new Survey("far"),house=houses[id as keyof typeof houses];
   const a=placeReviewedCentralPublicFront(front,id,house),old=house.place(raw,"archive");
   placeReviewedCentralPublicFront(far,id,house);expect(p.photo).toHaveLength(2);
   expect(a.sourceVolumes).toBe(old.sourceVolumes);expect(a.maxHeightM).toBe(old.maxHeightM);
   expect(parts(front).some(k=>k.startsWith(`reviewed${id}.`)&&k.includes(distinctive[Number(id) as keyof typeof distinctive]))).toBe(true);
   expect(parts(far).some(k=>k.startsWith(`reviewed${id}.`)&&k.includes("hipOrPitch"))).toBe(true);
   expect(parts(raw).some(k=>k.startsWith(`reviewed${id}.`))).toBe(false);
   expect(size(front)).toBeLessThan(1400);
  }
  const on=new Survey("near"),off=new Survey("near");expect(drawCentralSlobodskaya(on)).toEqual(drawCentralSlobodskaya(off,undefined,false,true,false));
 });
 it("adds both surveyed fence stretches once each, outside the prior Centralnaya frontage",()=>{
  const seen=Object.entries(street.blocks).flatMap(([cell,items])=>items.filter(p=>p.key.startsWith("middleSlob")).map(p=>[cell,p] as const));
  expect(seen).not.toHaveLength(0);
  expect(new Set(seen.map(([,p])=>p.basis))).toEqual(new Set(["15/21491/9903:fence_a:664","15/21491/9903:fence_a:666"]));
  for(const [c] of seen)expect(cells).toContain(c);
  for(const [c,p] of seen){const s=new Survey("near");verge(s,c);expect(parts(s).some(k=>k.includes(p.key))).toBe(true);expect(p.rings.flat().every(v=>v[1]!<-44000)).toBe(true);}
 });
});
