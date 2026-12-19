import { describe,it,expect } from "vitest";
import { eta2Gallery, eta2FlightGallery } from "../../../asset-packs/star-wars/spacecraft/ships/eta-2-jedi-starfighter/gallery";
import { availableCameraLocations, type GalleryBuilder } from "@scenurgy/asset-sdk";
const tested:GalleryBuilder[]=[eta2Gallery,eta2FlightGallery];
describe("Actis switchable diegetic instrumentation",()=>{
 for(const [index,card] of tested.entries())it("build "+index+" fits both pods, independent live controls and optical camera",async()=>{
 const detailed={...card.presets[0]!.values,astromech:false,detailedCockpit:true};
 const build=(lod:string,quality:"eco"|"ultra",opts={})=>card.buildGeometry!({...detailed,lod,...opts},{geometryQuality:quality});
 const near=await build("near","ultra"),eco=await build("near","eco"),mid=await build("mid","ultra");
 for(const m of [near,eco,mid]){
 const parts=m.meshes.filter(x=>x.part.startsWith("actis."));
 for(const id of ["live.screen.radar","live.screen.target","live.lamp.threat","live.lamp.boost","live.lamp.damage","live.stick","live.throttle"])expect(parts.some(x=>x.part==="actis."+id)).toBe(true);
 expect(parts.filter(x=>x.part.includes("live.screen.")).map(x=>x.indices.length)).toEqual([6,6]);
 expect(parts.every(d=>Array.from(d.positions).every(Number.isFinite)&&Array.from(d.normals??[]).every(Number.isFinite))).toBe(true);
 expect(availableCameraLocations(m).map(x=>x.id)).toContain("actis-instruments");
 }
 const count=(m:typeof near)=>m.meshes.filter(x=>x.part.startsWith("actis.")).reduce((n,x)=>n+x.indices.length/3,0);
 expect(count(near)).toBeGreaterThan(count(eco));expect(count(near)).toBeLessThan(16000);expect(count(mid)).toBeLessThan(count(near));
 for(const m of [await build("near","ultra",{detailedCockpit:false}),await build("far","ultra"),await build("near","ultra",{upholstery:false})])expect(count(m)).toBe(0);
 });
});
