import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {placeSlobodskayaOutbuilding,slobodskayaOutbuildingEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/slobodskaya-outbuildings";
import roof from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/slobodskaya-outbuilding-roof.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
describe("Separate Slobodskaya outbuilding fronts",()=>{
 it("keeps each source owner and archive height independent of photographed slopes",()=>{
  for(const id of ["3904267820","3905221780"] as const){
   const before=new Survey("near"),pic=new Survey("near"),far=new Survey("far"),h=houses[id];
   const archive=h.place(before,"archive");
   expect(placeSlobodskayaOutbuilding(pic,id,h)?.sourceVolumes).toBe(archive.sourceVolumes);
   placeSlobodskayaOutbuilding(far,id,h);
   expect(archive.maxHeightM).toBe(3);
   expect(slobodskayaOutbuildingEvidence[id].photoFront).not.toBe(slobodskayaOutbuildingEvidence[id].oblique);
   const p=parts(pic).filter(q=>q.startsWith("slobodskayaObservedOutbuilding."+id));
   expect(p.length).toBeGreaterThan(8);
   expect(parts(far).some(q=>q.startsWith("slobodskayaObservedOutbuilding."+id))).toBe(true);
   expect(parts(before).some(q=>q.startsWith("slobodskayaObservedOutbuilding."))).toBe(false);
   expect(p.some(q=>q.includes("atticWindowGlass"))).toBe(id==="3905221780");
   expect(p.some(q=>q.includes("observedDarkBay"))).toBe(id==="3904267820");
  }
  expect(roof.riseM).toBe(.94);
 });
 it("keeps neighboring road geometry and hides both reinterpretations in archive overview",()=>{
  const now=new Survey("near"),raw=new Survey("near"),overview=new Survey("far");
  expect(drawCentralSlobodskaya(now)).toEqual(drawCentralSlobodskaya(raw,undefined,false,true,false));
  drawCentralSlobodskaya(overview,undefined,true);
  for(const s of [raw,overview])expect(parts(s).some(p=>p.startsWith("slobodskayaObservedOutbuilding"))).toBe(false);
 });
});
