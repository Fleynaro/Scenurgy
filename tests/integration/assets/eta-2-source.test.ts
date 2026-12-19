import { describe, expect, it } from "vitest";
import { astromechRecipes, placeDroid } from "../../../asset-packs/star-wars/props/droids";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { eta2Gallery, eta2FlightGallery } from "@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter";
import { measure, readSettings, type Card } from "../../../apps/client/gallery/catalog";
import { validGalleryAnalyticPaint } from "@scenurgy/asset-sdk";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import flight from "../../../asset-packs/star-wars/spacecraft/ships/eta-2-jedi-starfighter/flight";

// Counts measured through the actual builder, with separate accounting for
// the optional standalone resident. Other model/provider caps are unchanged.
const limits = {
  near:{withResident:38417,empty:15955,max:45000,seat:812,native:0},
  mid:{withResident:18846,empty:7850,max:21500,seat:20,native:1},
  far:{withResident:6320,empty:2984,max:7000,seat:10,native:2},
} as const;
const tris=(meshes:readonly GalleryMesh[])=>meshes.reduce((n,m)=>n+m.indices.length/3,0);
const surfaces=(meshes:readonly GalleryMesh[])=>meshes.flatMap(m=>m.surfaces??[]);
const tiers=["near","mid","far"] as const;
const actions=["canopy","upper-radiators","lower-radiators"];

/** Published Models builder runs actual source kit mathematics, not the old provider envelope. */
describe("Eta-2 source Models edition with original Near chair and stand-alone resident",()=>{
 for(const lod of tiers)it(`${lod}: exact presets, semantic droid/cover and independent hinge endpoints`,async()=>{
   const defaults = await eta2Gallery.build({lod});
   const {withResident,empty,max:cap,seat,native}=limits[lod];
   const vacant = await eta2Gallery.build({lod,astromech:false});
   expect(measure(vacant).triangles).toBe(empty);
   expect(tris(defaults.meshes.filter(m=>m.part==="cockpit.seat"))).toBe(seat);
   const stock:GalleryMesh[]=[];
   placeDroid(stock,native,"astromech",{id:"resident",at:[0,0,0],yaw:0},{
     ...astromechRecipes[0][2],headTurn:51,thirdFoot:false,
   });
   const details=surfaces(defaults.meshes).filter(s=>s.part.startsWith("resident."));
   expect(details.map(s=>[s.part,s.slot,s.indexCount])).toEqual(
     surfaces(stock).map(s=>[s.part,s.slot,s.indexCount]),
   );
   expect(details.some(s=>s.part.endsWith(".head.eye"))).toBe(true);
   expect(details.some(s=>s.part.endsWith(".head.up.lens"))).toBe(lod!=="far");
   expect(eta2Gallery.fields).toEqual(eta2FlightGallery.fields);
   expect(measure(defaults).triangles).toBe(withResident);
   expect(defaults.meshes.every(m=>!m.surfaceMap)).toBe(true);
   expect(defaults.emissionControls?.[0]).toMatchObject({id:"power",initial:0,
     parts:["port.exhaust","starboard.exhaust"]});
   expect(eta2Gallery.buildGeometry).toBeTypeOf("function");
   expect(measure(await eta2Gallery.buildGeometry!({lod},{geometryQuality:"ultra"})).triangles).toBe(withResident);
   expect(defaults.meshes.some(m=>m.material==="eta.hull"&&validGalleryAnalyticPaint(m.analyticPaint))).toBe(true);
   expect(defaults.meshes.some(m=>m.material==="eta.foil"&&validGalleryAnalyticPaint(m.analyticPaint))).toBe(true);
   for(const preset of eta2Gallery.presets) {
     const model=await eta2Gallery.build({...preset.values,lod});
     expect(measure(model).triangles).toBeLessThanOrEqual(cap);
     const mechanism=model.mechanisms;
     if(!mechanism)throw Error("No mechanisms in source Models");
     expect(mechanism.controls.map(c=>c.id)).toEqual(actions);
     const upper=mechanism.controls.find(c=>c.id==="upper-radiators");
     const rig=compileDirectMechanismRig(mechanism);
     const sample=rig.sample(new Map(mechanism.controls.map(c=>[mechanismAddressKey(c),c===upper?1:c.initial])));
     expect(sample.filter(p=>p.part.endsWith(".upper"))).toHaveLength(2);
     expect(sample.filter(p=>p.part.endsWith(".upper")).every(p=>p.rotation[3]>0)).toBe(true);
   }
   for(const portSocket of [false,true]){
     for(const droidSeries of ["R2","R3","R4","R5","R6","R7","R8","R9"]){
       const m=await eta2Gallery.build({lod,portSocket,droidSeries,astromech:true,cover:true,
           upperFoils:40,lowerFoils:13,canopy:49,gear:true});
       expect(measure(m).triangles).toBeLessThanOrEqual(cap);
       expect(m.meshes.some(x=>x.surfaces?.some(s=>s.part.startsWith("resident.")))).toBe(true);
       expect(m.meshes.some(x=>x.part==="socket.cover")).toBe(false);
     }
     const vacant=await eta2Gallery.build({lod,portSocket,astromech:false,cover:false,canopy:68,
         upperFoils:89,lowerFoils:81});
     const cover=await eta2Gallery.build({lod,portSocket,astromech:false,cover:true});
     expect(vacant.meshes.some(x=>x.part==="socket")).toBe(true);
     expect(vacant.meshes.some(x=>x.part==="socket.cover"||x.part==="socket.collar")).toBe(false);
     expect(cover.meshes.some(x=>x.part==="socket.cover")).toBe(true);
   }
 });
 it("imports the old destructible checkbox without advertising unsupported native damage",()=>{
   const card:Card={...eta2Gallery,key:"star-wars/"+eta2Gallery.id,pack:"star-wars"};
   const preset=eta2FlightGallery.presets[0];
   if(!preset)throw Error("Expected legacy Models preset");
   // This pre-switch file predates the detailed cockpit, including its setting.
   const {detailedCockpit: _newSetting, ...old}=preset.values;
   const values={...old,destructible:true};
   const mapped=readSettings(card,{builder:card.key,version:1,values});
   expect(mapped).toEqual(preset.values);
   expect(card.fields.some(f=>f.key==="destructible")).toBe(false);
 });
 it("Flight keeps the tested procedural camera, floor and seat adapter",async()=>{
   expect(await flight.load()).toBe(eta2FlightGallery);
   expect(flight.profile.id).toBe(eta2Gallery.id);
   expect(flight.cabin?.cushion).toBe("seat");
 });
});
