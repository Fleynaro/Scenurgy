import {describe,expect,it} from "vitest";
import {houseEightB as house} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/eight-b";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/eight-b.json";
const orig=source.parts[0]!,ring=orig.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const tag=(m:ReturnType<Survey["model"]>,match:(id:string)=>boolean)=>m.meshes.flatMap(h=>(h.surfaces??[]).filter(s=>match(s.part)).flatMap(s=>Array.from(h.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)).map(i=>[h.positions[i*3]!,h.positions[i*3+1]!,h.positions[i*3+2]!])));
describe("Kondratovo number 8B, one source house with a five/eight-storey silhouette",()=>{
 it("retains the unmoved exact survey footprint and roof in archival mode, and places the upper wing above the north only",()=>{
  for(const lod of ["near","mid","far"] as const)for(const mode of ["archive","panorama"] as const){
   const d=new Survey(lod),f=house.place(d,mode),m=d.model();expect(f.sourceVolumes).toBe(1);expect(f.anchoredDoors).toBe(2);expect(f.archiveRoofMaxM).toBe(27);
   const upper=tag(m,x=>x.includes(".visibleNorthernWing.roof")),lower=tag(m,x=>x==="kondratovo.105900457.105900457.roof");
   expect(lower.length).toBeGreaterThan(0);expect(lower.every(([x,h,z])=>Math.abs(h!-(mode==="archive"?27:15.9))<.001&&ring.some(q=>Math.hypot(q[0]-x!,q[1]-z!)<.001))).toBe(true);
   if(mode==="archive")expect(upper).toHaveLength(0);else{const parts=m.meshes.flatMap(h=>h.surfaces??[]).map(t=>t.part);expect(parts).not.toContain("kondratovo.105900457.105900457.wall.0.10.eave");expect(parts).not.toContain("kondratovo.105900457.105900457.visibleNorthernWing.wall.0.3.foot");expect(upper.length).toBeGreaterThan(20);expect(upper.every(([x,h,z])=>Math.abs(h!-24.6)<.001&&z!>129&&ring.some(q=>Math.hypot(q[0]-x!,q[1]-z!)<.001))).toBe(true);}
   expect(new Set(tag(m,x=>x.includes(".entry.")&&x.endsWith(".leaf")).map(p=>p[1])).size).toBeGreaterThan(0);
  }
 });
 it("shows two separate roof bands on the card, and has photographs but no guessed third entrance",()=>{
  const m=house.card.build({lod:"near"}),a=house.card.build({lod:"near",heightMode:"archive"});
  expect(m.facts?.visualRoofTiers).toBe(2);expect(m.facts?.sourceGroup).toBe("105900457");expect(m.facts?.tallFloorCount).toBe(8);expect(m.facts?.lowFloorCount).toBe(5);
  expect(m.facts?.sourceVolumes).toBe(1);expect(m.facts?.facadeObservations).toBe(10);expect(a.facts?.archiveRoofMaxM).toBe(27);expect(a.facts?.renderedRoofMaxM).toBe(27);
  expect(m.meshes.flatMap(h=>h.surfaces??[]).some(s=>s.part.includes("eightB.glazedLoggia.7."))).toBe(true);
 });
});