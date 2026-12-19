import {describe,it,expect} from "vitest";
import {availableCameraLocations} from "@scenurgy/asset-sdk";
import {nimbusGallery} from "../../../asset-packs/star-wars/spacecraft/ships/alpha3-vwing/gallery";
const base=nimbusGallery.presets[0]!.values;
const build=(v:{[k:string]:string|number|boolean},quality:"eco"|"ultra"="ultra")=>nimbusGallery.buildGeometry({...base,...v},{geometryQuality:quality});
describe("installed Nimbus optical repeater",()=>{
 it("tracks the parked keel; keeps auxiliaries distinct from the radar, and stock and Far clean",async()=>{
 const near=await build({detailedCockpit:true}),eco=await build({detailedCockpit:true},"eco");
 const parked=await build({detailedCockpit:true,park:100}),mid=await build({detailedCockpit:true,lod:"mid"});
 const cooked=(m:typeof near)=>m.meshes.flatMap<{readonly part:string;readonly indexCount:number}>(row=>row.surfaces??[{part:row.part,indexCount:row.indices.length}]);
 for(const m of [near,eco,mid,parked]){
   const rows=cooked(m);for(const word of ["radar","systems","energy"]){const face=rows.filter(s=>s.part==="nimbus.live.screen."+word); expect(face.reduce((n,s)=>n+s.indexCount,0)).toBe(6);}
   expect(rows.find(s=>s.part==="nimbus.live.stick")).toBeTruthy();expect(rows.find(s=>s.part==="nimbus.live.throttle")).toBeTruthy();
   expect(rows.find(s=>s.part==="starboard.grip")).toBeFalsy();expect(rows.find(s=>s.part==="instrument0.readout")).toBeFalsy();
   expect(availableCameraLocations(m).map(x=>x.id)).toContain("nimbus-instruments");
 }
 expect(near.cameraLocations![0]!.eye[1]-parked.cameraLocations![0]!.eye[1]).toBeCloseTo(3.9-1.51,3);
 const tris=(m:typeof near)=>cooked(m).filter(s=>s.part.startsWith("nimbus.live.")).reduce((n,s)=>n+s.indexCount/3,0);
 expect(tris(near)).toBeGreaterThan(tris(eco));expect(tris(eco)).toBeGreaterThan(0);
 for(const v of [{detailedCockpit:false},{detailedCockpit:true,lod:"far"}])expect(tris(await build(v))).toBe(0);
 const bare=cooked(await build({detailedCockpit:true,displays:false}));
 expect(bare.some(s=>s.part.includes("live.screen"))).toBe(false);expect(bare.some(s=>s.part==="nimbus.live.stick")).toBe(true);
 },90000);
});
