import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeConnector,sadovoeConnectorEvidence,sadovoeConnectorCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-connector";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import cell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-3-z-2.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const whole=[raw as unknown as AreaTile],cut=cell.tiles as unknown as AreaTile[];
function build(lod:LOD,src:readonly AreaTile[]=whole,owner?:string){
 const s=new Survey(lod),count=drawSadovoeConnector(s,src,owner);return {count,meshes:s.model().meshes};
}
const tri=(o:ReturnType<typeof build>)=>o.meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Kondratovo southwest cross-drive",()=>{
 it.each(["near","mid","far"] as const)("replays identical north walk and south verge in the actual game cell at %s",lod=>{
  const result=build(lod);
  expect(build(lod,cut,sadovoeConnectorCell)).toStrictEqual(result);
  expect(build(lod,cut,"x-2-z-2").meshes).toHaveLength(0);
  expect(build(lod,whole.map(t=>({...t,streets:t.streets.filter(v=>v.id!=="1667475")}))).meshes).toHaveLength(0);
  expect(result.count.sadovoeConnectorCurbM).toBeCloseTo(51.215,3);
  expect(result.count.sadovoeConnectorAsphaltM2).toBeCloseTo(19.839,3);
  expect(result.count.sadovoeConnectorNorthWalkM2).toBeCloseTo(39.297,3);
  expect(result.count.sadovoeConnectorSouthVergeM2).toBeCloseTo(34.023,3);
 });
 it("keeps the original source layout and puts distinct surfaces on opposing sides",()=>{
  const owners=whole[0]!.streets.filter(v=>v.id===sadovoeConnectorEvidence.sourceRoad);
  expect(owners[0]!.lines).toStrictEqual([[[-22960,-15597],[-19659,-15819]]]);
  const points=(key:string)=>build("near").meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.endsWith("15231247."+key))
    .flatMap(r=>Array.from({length:r.indexCount},(_,i)=>{const j=m.indices[r.firstIndex+i]!*3;return[m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const;})));
  const lat=([e,,n]:readonly number[])=>n!+155.97+.0672523*(e!+229.60);
  expect(Math.min(...points("walk").map(lat))).toBeGreaterThan(2.34);
  expect(Math.max(...points("verge").map(lat))).toBeLessThan(-2.31);
  expect(Math.min(...points("walk").map(p=>p[1]))).toBeCloseTo(.014,3);
  expect(Math.max(...points("walk").map(p=>p[1]))).toBeGreaterThan(.079);
  const road=points("road");
  expect(road.every(p=>p[0]>-226&&p[0]<-199)).toBe(true);
 });
 it("omits narrow details at far without losing either physical street edge",()=>{
  const a=build("near"),b=build("mid"),c=build("far");
  expect(tri(a)).toBeGreaterThan(tri(b));expect(tri(b)).toBeGreaterThan(tri(c));
  expect(c.count.sadovoeConnectorGrassBlades).toBe(0);
  expect(a.count.sadovoeConnectorGrassBlades).toBeGreaterThan(10);
  expect(c.meshes.some(m=>m.surfaces?.some(r=>r.part.endsWith(".northCurbFace")))).toBe(true);
  expect(c.meshes.some(m=>m.surfaces?.some(r=>r.part.endsWith(".southCurbFace")))).toBe(true);
 });
});
