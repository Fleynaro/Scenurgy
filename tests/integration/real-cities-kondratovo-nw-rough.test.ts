import {describe,it,expect} from "vitest";
import {northwestRoughOwners} from "../../asset-packs/real-cities/perm/kondratovo/stream/rough-nw";
import inventory from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-rough-inventory.json";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {roughOwner} from "../../asset-packs/real-cities/perm/kondratovo/construction/rough-owner";
import base from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import south from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
const archives=[...base.buildings,...south.buildings];
describe("NW: frozen, georeferenced rough owners",()=>{
 it("covers the chosen groups without replacing a reviewed house or reusing its card",async()=>{
   const ids=Object.keys(northwestRoughOwners),cards=new Set();expect(ids.length).toBe(53);
   expect(ids.some(id=>inventory.alreadyAuthored.includes(id))).toBe(false);expect(inventory.alreadyAuthored.length+ids.length).toBe(69);
   for(const id of ids){const {card}=await northwestRoughOwners[id as keyof typeof northwestRoughOwners]();cards.add(card.id);
     expect((await card.build({lod:"far",heightMode:"panorama"})).facts?.sourceGroup).toBe(id);
   }expect(cards.size).toBe(ids.length);
 });
 it("places original geometry at the archived position, preserves roofs and null-height comparison",async()=>{
   let empty=0;for(const [id,load] of Object.entries(northwestRoughOwners)){
     const g=archives.find(b=>b.id===id)!;const {place,card}=await load();const survey=new Survey("far");const info=place(survey,"archive");
     expect(info.footprintsOnly).toBe(g.parts.filter(p=>p.h==null||p.h<=0).length);empty+=info.footprintsOnly;
     const mesh=survey.model().meshes.flatMap(m=>Array.from(m.positions)),
       xyz=g.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat())),x=xyz.map(a=>a[0]!/100),z=xyz.map(a=>a[1]!/100);
     expect(Math.min(...mesh.filter((_,i)=>i%3===0))).toBeCloseTo(Math.min(...x),3);
     expect(Math.max(...mesh.filter((_,i)=>i%3===2))).toBeCloseTo(Math.max(...z),3);
     expect(Math.max(...mesh.filter((_,i)=>i%3===1))).toBeCloseTo(Math.max(...g.parts.map(p=>p.h??.013)),3);
     const single=await card.build({lod:"mid",heightMode:"archive"}), q=single.meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===0));
     expect(Math.max(...q)+Math.min(...q)).toBeCloseTo(0,3);
   }expect(empty).toBeGreaterThan(0);
 });
 it("never turns screened walls into guessed openings or unknown height into archived measurement",()=>{
   const f={id:"test123",parts:[{id:"test123",h:null,polys:[{rings:[[[0,0],[900,0],[900,1000],[0,1000]]],roof:[0,1,2,0,2,3]}]}]} as const;
   const o=roughOwner(f,{provisionalHeightM:4,number:"X",inferBays:true,suppressBays:true});
   const design=o.place(new Survey("near"),"panorama"),archive=o.place(new Survey("near"),"archive");
   expect(design.maxHeightM).toBe(4);expect(design.sourceHeights).toBe(0);expect(design.windowCount).toBe(0);expect(archive.maxHeightM).toBe(.013);
 });

 it("has independently identified partial public frontage on eleven owners; comparison contains none of those finishes",async()=>{
   for(const [id,feature] of [["1580473564",".skylightGlass"],["1580456644",".russetRoofSlope"],["3115924457",".observedOchreFace"],["772955985",".saffronFace"],["3115918087",".publicMuralSky"],["1580474764",".visibleSiding"],["1580474964",".slatePitch"],["1580475834",".longSlope"],["3904384920",".hip"],["57228563",".publicGlass"],["1580607134",".wordmark"]]){
     const {place}=await northwestRoughOwners[id as keyof typeof northwestRoughOwners]();const s=new Survey("near"),a=new Survey("near");
     const facts=place(s,"panorama");place(a,"archive");
     if(id==="1580473564"){expect(facts.maxHeightM).toBe(7.8);expect(Math.max(...a.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBeCloseTo(.013,3);}
     if(id==="1580456644"){expect(facts.maxHeightM).toBe(7.5);expect(Math.max(...a.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBeCloseTo(.013,3);}
     if(id==="3115924457"){expect(facts.maxHeightM).toBe(8.6);const roof=a.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));expect(Math.max(...roof)).toBe(6);}
     expect("photoWitnessCount" in facts&&Number(facts.photoWitnessCount)>=(id==="1580474764"?1:2)).toBe(true);
     const parts=(t:Survey)=>t.model().meshes.flatMap(m=>m.surfaces?.map(s=>s.part)??[]);
     expect(parts(s).some(p=>p?.includes(feature!))).toBe(true);
     expect(parts(a).some(p=>p?.startsWith("public"))).toBe(false);
   }
 });
});
