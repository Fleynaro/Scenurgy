import {describe,expect,it} from "vitest";
import {houseEightA as house} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/eight-a";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/eight-a.json";
const part=source.parts[0]!,ring=part.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const prefix="kondratovo.105880591.105880591.";
describe("Kondratovo number 8A: two blank end walls and four balcony rows on a single five-storey house",()=>{
 it("does not remap any of the 108 corners or seven original entrances, in either display mode",()=>{
  expect(ring).toHaveLength(108);
  for(const lod of ["near","mid","far"] as const)for(const mode of ["archive","panorama"] as const){
   const d=new Survey(lod),f=house.place(d,mode),m=d.model();expect([f.sourceVolumes,f.anchoredDoors,f.archiveRoofMaxM]).toEqual([1,7,15]);
   const roof=new Set<string>(),leaves=new Set<string>();const fromRaw=new Set(ring.map(q=>q.map(v=>Math.fround(v)).join(":")));
   for(const a of m.meshes)for(const s of a.surfaces??[]){if(s.part.includes(".entry.")&&s.part.endsWith(".leaf"))leaves.add(s.part.split(".entry.")[1]!.split(".")[0]!);
    if(s.part!==prefix+"roof")continue;
    for(const i of a.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)){
     expect(Math.abs(a.positions[i*3+1]!-(mode==="archive"?15:16.65))).toBeLessThan(.0001);
     roof.add([a.positions[i*3]!,a.positions[i*3+2]!].join(":"));}}
   expect(roof).toEqual(fromRaw);expect(leaves).toEqual(new Set(source.doors.map(a=>String(a.source[2]))));
  }
 });
 it("shows markedly different public ends and no invented upper windows across three model LODs",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){const m=house.card.build({lod});const all=m.meshes.flatMap(h=>h.surfaces??[]).map(r=>r.part);
   expect(m.facts?.facadeObservations).toBe(16);expect(m.facts?.observedUpperLoggiaRows).toBe(4);expect(m.facts?.bodyRoofEstimateM).toBe(16.65);
   const wall=(k:number)=>all.filter(x=>x.startsWith(prefix+"wall.0."+k+"."));
   expect(wall(85).filter(x=>x.includes(".southEnd.stripe."))).toHaveLength(4);expect(wall(36).some(x=>x.endsWith(".eastEnd.stack"))).toBe(true);
   for(const k of [36,85])expect(wall(k).some(x=>x.includes(".upperLoggia.")||x.includes(".paired."))).toBe(false);
   for(const k of [0,4,8,88,92,96,100,104])for(let f=1;f<=4;f++)expect(wall(k).some(x=>x.includes(".upperLoggia."+f+"."))).toBe(true);
   expect(wall(2).some(x=>x.includes(".recess.vertical"))).toBe(true);expect(wall(106).some(x=>x.includes(".recess.vertical"))).toBe(false);expect(all.some(x=>x.includes(".openRail."))).toBe(true);expect(all.some(x=>x.endsWith(".publicShop.100.leaf"))).toBe(true);
   counts.push(m.meshes.reduce((sum,h)=>sum+h.indices.length/3,0));}
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
 });
});