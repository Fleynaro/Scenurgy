import {it,expect} from "vitest";
import {delta7Gallery} from "../../../asset-packs/star-wars/spacecraft/ships/delta-7/gallery";
import {availableCameraLocations} from "@scenurgy/asset-sdk";
const base={...delta7Gallery.presets[0]!.values,astromech:false,detailedCockpit:true};
const deck=(v:Record<string,string|number|boolean>={},quality:"eco"|"ultra"="ultra")=>delta7Gallery.buildGeometry({...base,...v},{geometryQuality:quality});
it("serves three live optical cells under the historical bubble; never bakes fake radar ticks behind the glass",async()=>{
 const near=await deck(),mid=await deck({lod:"mid"}),eco=await deck({},"eco");
 const owners=(m:typeof near)=>m.meshes.flatMap<{readonly part:string;readonly indexCount:number}>(x=>x.surfaces??[{part:x.part,indexCount:x.indices.length}]);
 for(const m of [near,mid,eco]){
  const rows=owners(m);for(const n of ["radar","target","energy"])expect(rows.filter(s=>s.part==="aethersprite.live.screen."+n).reduce((k,s)=>k+s.indexCount,0)).toBe(6);
  for(const n of ["lamp.threat","lamp.damage","lamp.boost","stick","throttle"])expect(rows.some(s=>s.part==="aethersprite.live."+n)).toBe(true);
  expect(rows.some(s=>s.part==="console.pointer"||s.part==="pilot.column")).toBe(false);expect(availableCameraLocations(m).map(c=>c.id)).toContain("aethersprite-instruments");
 }
 const cost=(m:typeof near)=>owners(m).filter(s=>s.part.startsWith("aethersprite.")).reduce((k,s)=>k+s.indexCount/3,0);
 expect(cost(near)).toBeGreaterThan(cost(eco));expect(cost(eco)).toBeGreaterThan(0);
 for(const m of [await deck({lod:"far"}),await deck({interior:false}),await deck({detailedCockpit:false})])expect(cost(m)).toBe(0);
},60000);
