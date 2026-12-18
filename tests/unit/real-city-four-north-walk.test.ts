import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {expect,it} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {Survey,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {placeFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import original from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-4.json";
import {drawFourNorthWalk,fourNorthWalkCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/residential-four-north/draw";
import {getNorthPorch,frontageWalkY} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/residential-four-north/porch";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/residential-four-north/frontage.generated.json";

type Tri=readonly[XYZ,XYZ,XYZ];
const position=(m:GalleryMesh,i:number):XYZ=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!];
function triangles(m:GalleryMesh,start=0,count=m.indices.length):Tri[]{
 const a:Tri[]=[];
 for(let i=start;i<start+count;i+=3)a.push([position(m,m.indices[i]!),position(m,m.indices[i+1]!),position(m,m.indices[i+2]!)]);
 return a;
}
function cover(q:XZ,[a,b,c]:Tri){
 const side=([e,,n]:XYZ,[x,,z]:XYZ)=>((x-e)*(q[1]-n)-(z-n)*(q[0]-e))/Math.hypot(x-e,z-n);
 const sides=[side(a,b),side(b,c),side(c,a)];
 return sides.every(x=>x>=-.002)||sides.every(x=>x<=.002);
}
const surfaces=(d:Survey)=>d.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({...r,material:m.material,tri:triangles(m,r.firstIndex,r.indexCount)})));
const digest=(parts:readonly string[])=>createHash("sha256").update(parts.slice().sort().join("\n")).digest("hex");
const signature=(m:ReturnType<typeof surfaces>[number])=>JSON.stringify([m.part,m.partType,m.material,m.tri]);
const footway=(d:Survey)=>surfaces(d).filter(p=>p.part.endsWith(".footway")).flatMap(p=>p.tri);

it("uses the real open northern street and preserves its geometric alignment",()=>{
 const t=areaTiles.find(t=>t.key==="15/21490/9902")!;
 const road=t.streets.filter(s=>s.kind==="road"&&s.id==="6492848"&&s.ref===0);
 const source={...t,buildings:[],streets:road};
 const raw=archiveDistrict([source],new Set(),false).meshes.flatMap(m=>triangles(m));
 const origin=JSON.stringify(road);
 for(const [s,z] of [[35,-1.8],[52,-2.78],[71,-4.46],[96,-6.68],[118,-8.63],[128,-9.53]] as const)
  expect(raw.some(t=>cover([s,z],t))).toBe(true);
 const d=new Survey("near"),v=drawFourNorthWalk(d,areaTiles);
 expect(v).toMatchObject({fourNorthWalkM2:144.421,fourNorthFlowerBedM2:8.187,fourNorthTrees:1,fourNorthShrubs:3,fourNorthSurfaceJoinM2:0});
 expect(JSON.stringify(road)).toBe(origin);
 const curb=surfaces(d).filter(s=>s.part.endsWith(".wall"));
 // Where the photo places the raised curb, the unchanged lower road
 // must touch its base in plan, not leave a gray crack or floating wall.
 for(const face of curb)for(const tr of face.tri)for(const [e,y,n] of tr)
  if(Math.abs(y-.025)<.00002)expect(raw.some(t=>cover([e,n],t)),[e,n].join(",")).toBe(true);
 const empty=new Survey("near");expect(drawFourNorthWalk(empty,[{...t,streets:[]}]).fourNorthWalkM2).toBe(0);
 expect(empty.model().meshes).toHaveLength(0);
});
it("joins exactly the six previously mapped visible porch toes and doors without floating steps",()=>{
 const ground=new Survey("near");drawFourNorthWalk(ground,areaTiles);const safe=footway(ground);
 const building=new Survey("near");const known=placeFour(building);const spans=surfaces(building);
 expect(known.doors).toBe(original.doors.length);expect(data.porches).toHaveLength(6);
 for(const a of data.porches){
  const s=getNorthPorch(original.group,a.source)!;
  expect(s).toBeDefined();
  const [e,n]=a.tip as [number,number];
  expect(safe.some(t=>cover([e,n],t)),a.source+" not connected").toBe(true);
  expect(original.doors.some(d=>String(d.source[2])===a.source)).toBe(true);
  const span=(ending:string)=>spans.filter(r=>r.part.endsWith(".entrance."+a.source+"."+ending)).flatMap(r=>r.tri.flat());
  const leaf=span("leaf"),landing=span("measured.landing"),lowest=span("measured.tread.0");
  expect(leaf.length).toBeGreaterThan(0);expect(landing.length).toBeGreaterThan(0);expect(lowest.length).toBeGreaterThan(0);
  expect(span("landing")).toHaveLength(0);
  expect(Math.min(...leaf.map(v=>v[1]))).toBeCloseTo(s.threshold,4);
  expect(Math.max(...landing.map(v=>v[1]))).toBeCloseTo(s.threshold,4);
  expect(Math.min(...lowest.map(v=>v[1]))).toBeCloseTo(0,4);
  expect(Math.max(...lowest.map(v=>v[1]))-frontageWalkY).toBeGreaterThan(.10);
  expect(Math.max(...lowest.map(v=>v[1]))-frontageWalkY).toBeLessThan(.17);
 }
 expect(getNorthPorch("57228191","2123226")).toBeUndefined();
});
it("makes one physical strip from both streamed game owners, with exactly matching contacts across E96",()=>{
 for(const lod of ["near","mid","far"] as const){
  const full=new Survey(lod);drawFourNorthWalk(full,areaTiles);
  const parts=[];const edges:XYZ[][]=[];
  for(const cell of fourNorthWalkCells){
   const file="asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+cell+".json";
   const tiles:AreaTile[]=JSON.parse(readFileSync(file,"utf8")).tiles;
   const lone=new Survey(lod),f=drawFourNorthWalk(lone,tiles,cell);expect(f.fourNorthWalkM2).toBeGreaterThan(40);
   const owner=surfaces(lone);parts.push(...owner.map(signature));
   const V=footway(lone).flat();
   expect(V.every(([e])=>cell==="x0-z-1"?e<=96:e>=96)).toBe(true);
   edges.push(V.filter(([e])=>e===96));
  }
  // Global material buckets have different index offsets from individual cells.
  expect(parts.length).toBe(surfaces(full).length);
  expect(digest(parts)).toBe(digest(surfaces(full).map(signature)));
  expect(edges.every(a=>a.length>=2)).toBe(true);
  const limits=(a:XYZ[])=>[Math.min(...a.map(v=>v[2])),Math.max(...a.map(v=>v[2]))];
  expect(limits(edges[0]!)).toEqual(limits(edges[1]!));
 }
});
