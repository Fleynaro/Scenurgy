import { describe, expect, it } from "vitest";
import { eta2Gallery, eta2FlightGallery } from "@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter";
import { measure, readSettings, type Card } from "../../../apps/client/gallery/catalog";
import { validGalleryAnalyticPaint } from "@scenurgy/asset-sdk";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import flight from "../../../asset-packs/star-wars/spacecraft/ships/eta-2-jedi-starfighter/flight";

const limits = {near:[18399,20000],mid:[9000,9500],far:[3430,3800]} as const;
const tiers=["near","mid","far"] as const;
const actions=["canopy","upper-radiators","lower-radiators"];

/** Published Models builder runs actual source kit mathematics, not the old provider envelope. */
describe("Eta-2 exact v9 Models edition",()=>{
 for(const lod of tiers)it(`${lod}: exact presets, semantic droid/cover and independent hinge endpoints`,async()=>{
   const defaults = await eta2Gallery.build({lod});
   const [count,cap]=limits[lod];
   expect(eta2Gallery.fields).toEqual(eta2FlightGallery.fields);
   expect(measure(defaults).triangles).toBe(count);
   expect(defaults.meshes.every(m=>!m.surfaceMap)).toBe(true);
   expect(defaults.emissionControls?.[0]).toMatchObject({id:"power",initial:0,
     parts:["port.exhaust","starboard.exhaust"]});
   expect(eta2Gallery.buildGeometry).toBeUndefined();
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
   const values={...preset.values,destructible:true};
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

