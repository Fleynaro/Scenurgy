import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g4804172896";
import {owner as wood} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g6457134482";
import {vodoprovodnayaTowerEntry as entry} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/tower-4804172896-frontage";
const lods=["near","mid","far"] as const;
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
describe("Two verified southwest public frontages",()=>{
 it("binds the single visible tower entry and preserves the 48 m source and continuous balcony shape at every LOD",()=>{
  expect(entry.sourceId).toBe("665702");expect(entry.projectedWallM).toBeCloseTo(20.3,1);
  const stats=[];
  for(const l of lods){
   const s=new Survey(l),a=new Survey(l);tower.place(s,"panorama");tower.place(a,"archive");
   expect(max(s)).toBeCloseTo(48,4);expect(max(a)).toBe(48);
   const p=names(s);
   expect(p.filter(n=>n.includes("continuousBalconyGlass"))).toHaveLength(15);
   expect(p.filter(n=>n.includes("mappedEntrance665702Backing"))).toHaveLength(1);
   expect(p.filter(n=>n.includes("continuousBalconyGlass")).every(n=>n.includes(".edge0.1."))).toBe(true);
   expect(p.some(n=>n.includes(".edge0.5.")&&n.includes("returnGlass"))).toBe(true);
   expect(names(a).some(n=>n.includes("mappedEntrance"))).toBe(false);stats.push(tris(s));
  }
  expect(stats[0]!).toBeGreaterThan(stats[1]!);
  expect(stats[1]!).toBeGreaterThan(stats[2]!);
 });
 it("shows a real gable and single upper double sash, never adds a wooden-house doorway",()=>{
  const counts=[];
  for(const l of lods){
   const s=new Survey(l),a=new Survey(l);wood.place(s,"panorama");wood.place(a,"archive");
   const p=names(s);
   expect(max(s)).toBeCloseTo(6,4);expect(max(a)).toBe(6);
   expect(p.some(n=>n.includes("foldedRoof"))).toBe(true);
   expect(p.filter(n=>n.includes("atticDoubleSash.glass"))).toHaveLength(1);
   expect(p.some(n=>n.includes("Door")||n.includes("Entrance"))).toBe(false);
   expect(names(a).some(n=>n.includes("foldedRoof"))).toBe(false);counts.push(tris(s));
  }
  expect(counts[0]!).toBeGreaterThan(counts[2]!);
 });
});
