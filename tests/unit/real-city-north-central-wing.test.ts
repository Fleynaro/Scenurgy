import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {northCentralWingEvidence,placeNorthCentralWing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/north-central-wing";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
describe("North Centralnaya photographed upper row and forecourt roof",()=>{
 it("preserves archive owners and only adds confirmed low canopy roof and window/dormer geometry",()=>{
  for(const id of ["1580381874","6986060820"] as const){
   const before=new Survey("near"),now=new Survey("near"),far=new Survey("far"),h=houses[id];
   const archive=h.place(before,"archive");
   expect(archive.maxHeightM).toBe(id==="1580381874"?8:3);
   expect(placeNorthCentralWing(now,id,h)?.sourceVolumes).toBe(archive.sourceVolumes);
   placeNorthCentralWing(far,id,h);
   expect(northCentralWingEvidence[id].photos).toHaveLength(2);
   const p=parts(now).filter(q=>q.startsWith("northCentralPhotographicWing."+id));
   expect(p.some(q=>q.includes("observedDormerWindowPane"))).toBe(id==="1580381874");
   expect(p.some(q=>q.includes("observedMetalCover"))).toBe(id==="6986060820");
   if(id==="6986060820")expect(parts(now).every(q=>!q.includes(".base."))).toBe(true);
   expect(p.every(q=>!q.includes("door")&&!q.includes("garage"))).toBe(true);
   expect(parts(far).some(q=>q.startsWith("northCentralPhotographicWing."+id))).toBe(true);
   expect(parts(before).some(q=>q.startsWith("northCentralPhotographicWing"))).toBe(false);
  }
  expect(northCentralWingEvidence["1580381874"].control).toBe("1580381274");
 });
 it("does not touch existing road counts, cap-only overview, or the overlapping lower owner",()=>{
  const now=new Survey("near"),off=new Survey("near"),overview=new Survey("far");
  expect(drawCentralSlobodskaya(now)).toEqual(drawCentralSlobodskaya(off,undefined,false,true,false));
  drawCentralSlobodskaya(overview,undefined,true);
  expect(parts(overview).some(x=>x.startsWith("northCentralPhotographicWing"))).toBe(false);
  expect(parts(now).some(q=>q.startsWith("rough1580381274."))).toBe(true);
 });
});
