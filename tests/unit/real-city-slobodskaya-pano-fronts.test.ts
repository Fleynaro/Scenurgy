import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {furtherCentralEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/slobodskaya-front-evidence";
import {placeReviewedCentralPublicFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/reviewed-street-front";
import {centralPublicVergesSource as street} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-public-verges";
const tests={2241470728:"verandaArch",2024640125:"visibleEntry",4165153739:"glazedBaySill",1580379904:"observedGarageDoor",1580396604:"atticWindow"} as const;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
const faces=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Five photograph-informed fronts on the Centralnaya to Slobodskaya branch",()=>{
 it("adds only the distinctive public facade of each independent, source-bound owner",()=>{
  const ids=Object.keys(furtherCentralEvidence) as unknown as (keyof typeof tests)[];
  expect(ids).toHaveLength(5);
  for(const id of ids){
   const owner=houses[id],near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),raw=new Survey("near");
   const a=placeReviewedCentralPublicFront(near,String(id),owner),arch=owner.place(raw,"archive");
   placeReviewedCentralPublicFront(mid,String(id),owner);placeReviewedCentralPublicFront(far,String(id),owner);
   expect(arch.sourceVolumes).toBe(a.sourceVolumes);expect(arch.maxHeightM).toBe(a.maxHeightM);
   expect(parts(near).some(r=>r.startsWith(`reviewed${id}.`)&&r.includes(tests[id]))).toBe(true);
   expect(parts(raw).some(r=>r.startsWith("reviewed"))).toBe(false);expect(parts(far).some(r=>r.startsWith(`reviewed${id}.`))).toBe(true);
   expect([...near.model().meshes].every(mesh=>mesh.positions.every(Number.isFinite))).toBe(true);
   expect(faces(far)).toBeLessThan(faces(near));
   if(String(id)==="2241470728"){
    expect(parts(near).some(r=>r.startsWith("rough2241470728.")&&r.endsWith(".cap"))).toBe(true);
    expect(parts(near).some(r=>r.startsWith("reviewed2241470728.")&&r.includes("hipOrPitch"))).toBe(false);
   }
  }
 });
 it("adds only the directly adjoining maroon fence strip with no overlapping archive x-range",()=>{
  const patches=Object.values(street.blocks).flat();
  const newly=patches.find(p=>p.key.startsWith("eastObservedMaroonPanels")),prior=patches.find(p=>p.key.startsWith("eastNorthPanels"));
  expect(newly?.basis).toBe(prior?.basis);
  expect(newly?.rings.flat().every(p=>p[0]!>=73500)).toBe(true);
  expect(prior?.rings.flat().every(p=>p[0]!<=73500)).toBe(true);
  expect(newly?.material).toBe("agedBrownRibbedMetal");
 });
});
