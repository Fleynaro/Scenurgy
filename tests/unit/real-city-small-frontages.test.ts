import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSmallFrontages,smallFrontageByGroup,smallFrontageCards,smallFrontageIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-small-frontages";
import blue from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-blue-hip-kiosk.json";
import white from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-white-hip-outbuilding.json";
import fiveB from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-five-b-split.json";

const lods=["near","mid","far"] as const,sources=[blue,white,fiveB];
const yMax=(mm:ReturnType<Survey["model"]>)=>Math.max(...mm.meshes.flatMap(m=>
 Array.from(m.positions).filter((_,i)=>i%3===1)));
describe("separate small real exteriors",()=>{
 it("selects the right three source groups, not their similar neighbours or screened houses",()=>{
   expect(smallFrontageCards.map(r=>r.id)).toEqual(sources.map(r=>r.id));
   expect(smallFrontageIds).toEqual(sources.map(r=>r.group));
   for(const danger of ["3319951865","1580486774","1580487334","1580473654","6993306690"])
     expect(smallFrontageByGroup[danger]).toBeUndefined();
   for(const s of sources)expect(s.doors).toEqual([]);
   for(const lod of lods){
     const d=new Survey(lod);
     expect(drawSmallFrontages(d)).toEqual({smallFrontages:3,volumes:4,photoObservations:9,doors:0});
     const surfaces=d.model().meshes.flatMap(q=>q.surfaces??[]);
     expect(surfaces.some(s=>/entry|access|family|vehicle|person/i.test(s.part))).toBe(false);
     expect(new Set(surfaces.map(s=>s.part.split(".")[1])).size).toBe(3);
   }
 });
 it("keeps the map-specific height when changing modes and does not add the adjacent roof to 5B",()=>{
   for(const [i,s] of sources.entries())for(const lod of lods){
      const card=smallFrontageByGroup[s.group]!.card,archive=card.build({lod,heightMode:"archive"}),photo=card.build({lod,heightMode:"panorama"});
      expect(yMax(archive)).toBeCloseTo([3,6,3][i]!,4);
      expect(yMax(photo)).toBeCloseTo([4.2,5.02,3][i]!,4);
      const archiveFoundation=archive.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>s.part.endsWith(".base")).map(s=>s.indexCount));
      const photoFoundation=photo.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>s.part.endsWith(".base")).map(s=>s.indexCount));
      expect(archiveFoundation).toEqual(photoFoundation);
   }
 });
});
