import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {houseTwentyWest} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twenty-west";
import {twentyWestEvidence,twentyWestHeights} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twenty-west-evidence";

type Model=ReturnType<typeof houseTwentyWest.card.build>;
const part="kondratovo.57228228.105874559.wall.0.";
const all=()=>true;
const n=(m:Model)=>m.meshes.flatMap(q=>(q.surfaces??[]).map(r=>r.part));
/** Canonical triangle-order-independent receipts from the unmodified e200bc49.
 * Using complete material/ordered triangle data, not a threshold or vertex count. */
function digest(m:Model,select:(p:string)=>boolean,dropHeight=false){
 const rows:string[]=[];for(const q of m.meshes)for(const r of q.surfaces??[]){if(!select(r.part))continue;
  const v=Array.from(q.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>dropHeight?[q.positions[3*i],q.positions[3*i+2]]:
   [...q.positions.slice(3*i,3*i+3),...q.normals!.slice(3*i,3*i+3)]);
  rows.push(JSON.stringify([r.part,r.partType,q.material,q.color,q.stock,q.roughness,q.metallic,v]));
 }return createHash("sha256").update(rows.sort().join("\n")).digest("hex").slice(0,20);
}
const beforeArchive=["aec0fc35b645099c392a","65bcb5706d00dcaff549","ef7cea22e3743ca3420b"] as const;
const beforeEntrances=["c3fff4778dfef12d09b5","c3fff4778dfef12d09b5","918085bdacec26139bcf"] as const;
describe("Kondratovo No. 20 west street elevation",()=>{
 it("selects different measured roof heights and keeps independent observations explicit",()=>{
  expect(new Set([...twentyWestEvidence.west,...twentyWestEvidence.east]).size).toBe(6);
  expect(Object.values(twentyWestHeights).map(v=>v.sourceHeightM).sort()).toEqual([21,24,24]);
  expect(new Set(Object.values(twentyWestHeights).map(v=>v.visualHeightM)).size).toBe(3);
  for(const a of Object.values(twentyWestHeights)){
   expect(new Set(a.compared.map(v=>v.station)).size).toBeGreaterThanOrEqual(2);
   for(const m of a.compared){expect(m.roofM).toBeGreaterThanOrEqual(a.workingRangeM[0]);expect(m.roofM).toBeLessThanOrEqual(a.workingRangeM[1]);}
  }
 });
 for(const [i,lod]of(["near","mid","far"]as const).entries())it(lod+" separates a pair of opposed glazed banks from plain centre and preserves the exact archive",()=>{
  const a=houseTwentyWest.card.build({lod,heightMode:"archive"}),b=houseTwentyWest.card.build({lod,heightMode:"panorama"}),names=n(b);
  expect(digest(a,all)).toBe(beforeArchive[i]);expect(digest(b,s=>s.includes(".entry."))).toBe(beforeEntrances[i]);
  expect(digest(b,s=>s.endsWith(".roof"),true)).toBe("3a29d1aae466283a4bf3");
  expect(a.facts?.renderedRoofMaxM).toBe(24);expect(b.facts?.renderedRoofMaxM).toBe(28.4);
  expect(b.facts?.anchoredDoors).toBe(2);expect(b.facts?.sourceDoorAnchors).toBe(2);
  for(const e of [10,14]){
   const tag=part+e+".westMeasured.",ids=names.filter(s=>s.startsWith(tag));
   expect(ids.filter(s=>s.includes(".gallery.")&&s.endsWith(".frame"))).toHaveLength(18);
   expect(ids.filter(s=>s.includes(".baseLights.")&&s.endsWith(".casing"))).toHaveLength(6);
  }
  expect(names.filter(s=>s.startsWith(part+"12.westMeasured.centre.")&&s.endsWith(".casing"))).toHaveLength(28);
  expect(names.some(s=>s.startsWith(part+"12.westMeasured.gallery"))).toBe(false);
  expect(names.some(s=>s.startsWith(part+"10.westMeasured.gallery.0.0.lower."))).toBe(true);
  expect(names.some(s=>s.startsWith(part+"14.westMeasured.gallery.0.0.lower."))).toBe(false);
  expect(names.some(s=>s.startsWith(part+"14.westMeasured.gallery.0.2.lower."))).toBe(true);
  expect(names.some(s=>s.startsWith(part+"21.observed20.singleLight."))).toBe(true);
  expect(n(a).some(s=>s.includes(".westMeasured."))).toBe(false);
 });
 it("keeps the HD street appearance without making Near, Mid or Far more expensive than the earlier bay repetition",()=>{
  const oldTriangles=[9808,7718,1820];
  const tri=(["near","mid","far"]as const).map(lod=>houseTwentyWest.card.build({lod}).meshes.reduce((s,m)=>s+m.indices.length/3,0));
  for(let i=0;i<tri.length;i++)expect(tri[i]!).toBeLessThanOrEqual(oldTriangles[i]!);
  expect(tri[0]!).toBeGreaterThan(tri[1]!);expect(tri[1]!).toBeGreaterThan(tri[2]!);
  console.info("No.20 triangles Near/Mid/Far",tri);
 });
});
