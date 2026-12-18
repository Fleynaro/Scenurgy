import {createHash} from "node:crypto";
import archive from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eighteen-west.json";
import {observedEighteenDoor} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eighteen-east-entry";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {drawSurveyedHouse} from "../../asset-packs/real-cities/perm/kondratovo/construction/surveyed-house";
import {drawSadovoeLawn} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-frontage-planting";
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {houseEighteen} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eighteen-west";
import {drawSadovoePlanting,sadovoePublicPlantGroups} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-frontage-planting";
import {sadovoeFrontageParkingSlots,sadovoeFrontageCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-frontage";
// Compare every position and normal outside the two south edges and the two overlapping entrance edges with the original house.
function unaffected(s:Survey){const digest:string[]=[];for(const m of s.model().meshes)for(const r of m.surfaces!){
 if(r.part.includes("105866995.wall.0.10.")||r.part.includes("105866995.wall.0.12.")||r.part.includes("105866995.wall.0.3.")||r.part.includes("6984263610.wall.0.3."))continue;
 const arr:number[]=[];for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const k=m.indices[i]!*3;arr.push(m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!,m.normals![k]!,m.normals![k+1]!,m.normals![k+2]!);}
 digest.push(m.material+"|"+r.part+"|"+createHash("sha256").update(Buffer.from(Float32Array.from(arr).buffer)).digest("hex"));}return digest.sort();}
describe("No.18 public south-end refinement",()=>{
 it.each(["near","mid","far"] as const)("keeps original entrance, height, other faces and seven stacked windows at %s",lod=>{
  const s=new Survey(lod),f=houseEighteen.place(s,"panorama"),ns=s.model().meshes.flatMap(m=>m.surfaces!.map(r=>r.part));
  const before=new Survey(lod),previous=drawSurveyedHouse(before,archive,{description:"baseline",sightings:[],unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},fronts:{east:{family:"ochre-columns",bayM:4.35,wall:"goldBrick",detail:"deepBrick"},west:{family:"cocoa-gallery",bayM:5.12,wall:"honey",detail:"darkBrick"},north:{family:"plain",bayM:4.43,wall:"honey",detail:"warmBand"}}});
  expect(previous.anchoredDoors).toBe(0);expect(f.anchoredDoors).toBe(1);expect(f.sourceDoorAnchors).toBe(1);expect(unaffected(s)).toEqual(unaffected(before));expect(f.renderedRoofMaxM).toBe(24);expect(ns.filter(n=>/swSouth\.ochre\.row\.\d\.frame$/.test(n))).toHaveLength(7);
  expect(ns.filter(n=>n.includes("swSouth")&&!n.includes(".wall.0.10.")&&!n.includes(".wall.0.12."))).toHaveLength(0);
  expect(ns.filter(n=>n.includes(".12.")&&n.includes(".pane."))).toHaveLength(0);expect(ns.filter(n=>n.includes("swSouth")&&n.includes(".cooler.")).length).toBe(lod==="far"?0:5);
  const host=observedEighteenDoor(archive),mapped=archive.doors[0]!,display=host.source.doors[0]!;expect(mapped.source[2]).toBe("2052163");
  expect(display.point).toBe(mapped.point);expect(display.source).toBe(mapped.source);expect(host.source.parts).toBe(archive.parts);expect(mapped.part).toBe("105866995");expect(display.part).toBe("6984263610");expect(host.depth!).toBeGreaterThan(.15);expect(host.depth!).toBeLessThan(.27);
  const leaves=s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.endsWith(".entry.2052163.leaf")).map(r=>Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>[m.positions[i*3]!,m.positions[i*3+2]!])));
  expect(leaves).toHaveLength(1);const original=sourcePoint(archive.anchorTile[1]!,mapped.point[0]!/archive.units,mapped.point[1]!/archive.units,archive.anchorTile[0]!);
  const xs=leaves[0]!.map(p=>p[0]!),zs=leaves[0]!.map(p=>p[1]!);const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2;
  expect(Math.hypot(x-original[0],z-original[1])).toBeLessThan(.35);expect(ns.filter(n=>n.endsWith(".publicEntry.2052163.stone"))).toHaveLength(1);
 });
 it("joins the lawn at x=-192 without duplicate parking or unsupported floating shrubs",()=>{
  function area(s:Survey){let area=0;for(const m of s.model().meshes)for(const r of m.surfaces!)for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){const p=[0,1,2].map(n=>m.indices[i+n]!*3),x=p.map(k=>m.positions[k]!),z=p.map(k=>m.positions[k+2]!);area+=Math.abs((x[1]!-x[0]!)*(z[2]!-z[0]!)-(x[2]!-x[0]!)*(z[1]!-z[0]!))/2;}return area;}
  const a=new Survey("mid"),b=new Survey("mid"),c=new Survey("mid");drawSadovoeLawn(a);drawSadovoeLawn(b,"x-2-z-3");drawSadovoeLawn(c,"x-3-z-3");expect(area(c)).toBeGreaterThan(1);expect(area(a)).toBeCloseTo(area(b)+area(c),2);
  for(const lod of ["near","mid","far"] as const){const s=new Survey(lod);drawSadovoePlanting(s);const v=s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(f=>f.part.endsWith(".base")||f.part.endsWith("reddening.trunk")).map(f=>Math.min(...Array.from(m.indices.slice(f.firstIndex,f.firstIndex+f.indexCount),i=>m.positions[i*3+1]!))));expect(v).toHaveLength(3);expect(v.every(y=>y<.014)).toBe(true);}
 });
 it("keeps all reviewed greenery outside parking/ribbon and pedestrian walk, in the intended game cell",()=>{
  for(const g of sadovoePublicPlantGroups){
   expect("x"+Math.floor(g.east/96)+"-z"+Math.floor(g.north/96)).toBe(sadovoeFrontageCell);
   expect(g.east).toBeLessThan(-170);for(const q of sadovoeFrontageParkingSlots)expect(Math.hypot(q.position[0]-g.east,q.position[2]-g.north)).toBeGreaterThan(7.5);}
  const s=new Survey("mid");drawSadovoePlanting(s);const meshes=s.model().meshes,ids=new Set(meshes.flatMap(m=>m.surfaces!.map(q=>q.part)));
  expect(ids.has("sadovoe.parking.publicFootway")).toBe(true);expect(ids.has("sadovoe.parking.rail.top.5")).toBe(true);
  for(const m of meshes)expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);
 });
});
