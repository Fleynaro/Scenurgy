import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {drawNorthernOrdinary,northernOrdinaryByGroup,northernOrdinaryCards,northernOrdinaryIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-northern-ordinary";
import garages from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-nineteen-garages.json";
import hall from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-one-a-public-hall.json";
import ochre from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/north-blind-ochre-block.json";
type Mode="archive"|"panorama";
const model=(id:string,lod:LOD,mode:Mode="panorama")=>northernOrdinaryByGroup[id]!.card.build({lod,heightMode:mode});
const list=(m:ReturnType<Survey["model"]>)=>m.meshes.flatMap(x=>(x.surfaces??[]).map(s=>s.part));
function positions(m:ReturnType<Survey["model"]>,part:string){
 return m.meshes.flatMap(x=>(x.surfaces??[]).filter(s=>s.part===part).flatMap(s=>
   Array.from({length:s.indexCount},(_,i)=>{const k=x.indices[s.firstIndex+i]!*3;
     return [x.positions[k]!,x.positions[k+1]!,x.positions[k+2]!] as const;})));
}
describe("north-central ordinary exterior shell owners",()=>{
 it("has seven unique IDs and no access record at any LOD",()=>{
   expect(northernOrdinaryIds).toEqual(["3695014464","1580613074","1580615934","1580615994","57228590","3319951865","105867266"]);
   expect(new Set(northernOrdinaryCards.map(c=>c.id)).size).toBe(7);
   expect(northernOrdinaryByGroup["1580616074"]).toBeUndefined();
   expect(northernOrdinaryByGroup["3319952095"]).toBeUndefined();
   for(const lod of ["near","mid","far"] as const){
     const s=new Survey(lod),facts=drawNorthernOrdinary(s),m=s.model();
     expect(facts).toEqual({northOrdinaryBuildings:7,northOrdinaryVolumes:10,
       northOrdinaryVisibleViews:16,northOrdinaryResidentialDoors:0});
     expect(list(m).some(k=>k.includes(".entry."))).toBe(false);
     expect(m.meshes.every(x=>x.positions.every(Number.isFinite)&&x.indices.every(i=>3*i<x.positions.length))).toBe(true);
   }
 });
 it("respects archived outer vertices, closed seam and floor height",()=>{
   const d=new Survey("mid");drawNorthernOrdinary(d,"archive");const m=d.model();
   for(const source of [garages,hall,ochre]) for(const p of source.parts){
     const key="kondratovo."+source.group+"."+p.id+".roof",out=positions(m,key);
     const known=p.rings.flat().map(([u,v])=>sourcePoint(source.anchorTile[1]!,u!/source.units,v!/source.units,source.anchorTile[0]!));
     expect(out.length).toBeGreaterThan(2);
     expect(out.every(([e,h,n])=>h===p.height&&known.some(k=>Math.hypot(k[0]-e,k[1]-n)<.00008))).toBe(true);
   }
   const p=ochre.parts[0]!;
   expect(new Set(p.source.map(x=>x[0])).size).toBe(2);
   const r=p.rings[0]!;
   expect(r.some(p=>p[1]!<16384)).toBe(true);
   expect(r.some(p=>p[1]!>16384)).toBe(true);
   expect(r.some((x,i)=>x[1]===16384&&r[(i+1)%r.length]![1]===16384)).toBe(false);
 });
 it("draws real differences, not the same glass pattern on every shell",()=>{
   const garage=list(model(garages.group,"near")),white=list(model(hall.group,"near")),blank=list(model(ochre.group,"near"));
   expect(garage.filter(s=>s.includes(".closedGarageFacing.")).length).toBeGreaterThan(7);
   expect(white.filter(s=>s.includes(".longUpperSash.")).length).toBeGreaterThan(20);
   expect(blank.some(s=>s.includes(".longBrownCourse."))).toBe(true);
   expect(blank.some(s=>s.includes(".pane."))).toBe(false);
 });
});
