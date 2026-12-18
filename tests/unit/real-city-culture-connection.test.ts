import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {expect,it} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {Survey,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {cultureWalkProof,drawCultureWalkConnection} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/culture-public-connection";
import {cultureWalkAxis,cultureWalkCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/culture-public-connection/owner";
import {detailedCrossingAxes,southCrossingCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/reviewed-crossing-owners";
import {drawSouthCrossings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings";
import baked from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/culture-public-connection/connection.generated.json";

type Tri=readonly[XYZ,XYZ,XYZ];
const v=(m:GalleryMesh,i:number):XYZ=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!];
function tris(m:GalleryMesh,start=0,N=m.indices.length){
 const out:Tri[]=[];for(let i=start;i<start+N;i+=3)out.push([v(m,m.indices[i]!),v(m,m.indices[i+1]!),v(m,m.indices[i+2]!)]);return out;
}
function elevation([e,n]:XZ,[a,b,c]:Tri):number|undefined{
 const det=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
 if(Math.abs(det)<.0000001)return;
 const x=e-c[0],z=n-c[2],u=((b[2]-c[2])*x+(c[0]-b[0])*z)/det,v=((c[2]-a[2])*x+(a[0]-c[0])*z)/det,w=1-u-v;
 // Limit error in metres, not relative to triangle area. The originals
 // are centimetre-quantised and the new lips use actual millimetres.
 if(Math.min(u*Math.hypot(...[a[0]-b[0],a[2]-b[2]]),v*Math.hypot(b[0]-a[0],b[2]-a[2]),w*Math.hypot(c[0]-b[0],c[2]-b[2]))<-.0028)return;
 return u*a[1]+v*b[1]+w*c[1];
}
const range=(m:GalleryMesh,k:string)=>m.surfaces?.filter(x=>x.part.includes(k)).flatMap(x=>tris(m,x.firstIndex,x.indexCount))??[];
const record=(d:Survey,n:string)=>d.model().meshes.flatMap(m=>range(m,n));
const height=(p:XZ,g:readonly Tri[])=>Math.max(...g.map(t=>elevation(p,t)??-Infinity));
const tile=areaTiles.find(a=>a.key===cultureWalkProof.tile)!;
const actualIds=new Set([cultureWalkProof.road,"10667617",...cultureWalkProof.walks]);
const raw=archiveDistrict([{...tile,buildings:[],streets:tile.streets.filter(f=>actualIds.has(f.id))}],new Set(),false).meshes;
const rawRoads=raw.filter(x=>x.part.endsWith("/roads")).flatMap(x=>tris(x));
const initial=tile.streets.find(f=>f.id===cultureWalkAxis&&f.kind==="crossing")!;

it("patches only the exact 2025 crossing axis and keeps the real road and pedestrian endpoints",()=>{
 const lines=initial.lines?.[0]?.map(([e,n])=>[e/100,n/100]);
 expect(lines).toEqual(baked.axis);
 for(const [i,id] of cultureWalkProof.walks.entries()){
  const f=tile.streets.find(x=>x.id===id&&x.kind==="walk")!;
  expect(f.lines?.[0]?.[0]?.map(n=>n/100)).toEqual(lines?.[i]);
 }
 const a=archiveDistrict([tile],new Set(),false,undefined,false,true),
   b=archiveDistrict([tile],new Set(),false,undefined,false,true,detailedCrossingAxes);
 expect(a.meshes.flatMap(x=>x.surfaces??[]).some(s=>s.part.includes(".f13259950.crossing."))).toBe(true);
 expect(b.meshes.flatMap(x=>x.surfaces??[]).some(s=>s.part.includes(".f13259950.crossing."))).toBe(false);
 expect(a.meshes.find(x=>x.part.endsWith("/roads"))).toEqual(b.meshes.find(x=>x.part.endsWith("/roads")));
 const hole={...tile,streets:tile.streets.filter(f=>f.id!==cultureWalkProof.walks[1])};
 const none=new Survey("near");
 expect(drawCultureWalkConnection(none,[hole],cultureWalkCell).cultureZebraBars).toBe(0);
 expect(none.model().meshes).toHaveLength(0);
});
it("supports all the painted widths and joins both eligible walk ends without covering road over the curb",()=>{
 const d=new Survey("near"),f=drawCultureWalkConnection(d,areaTiles,cultureWalkCell);
 expect(f).toMatchObject({cultureZebraBars:7,cultureSeparateCheckerSquares:30,cultureWalkSignPosts:2,cultureWalkCurbRuns:6});
 expect(f.cultureWalkWingsM2).toBeCloseTo(9.994,3);
 expect(f.cultureWalkApronsM2).toBeCloseTo(9.004,3);
 expect(f.cultureWalkLipsM2).toBeCloseTo(1.833,3);
 const road=[...rawRoads,...record(d,"culture.publicCrossing.streetApron")];
 for(const f of ["zebra","humpPaint"])for(const t of record(d,"culture.publicCrossing."+f+".")){
  for(const [x,y,z] of t){
   expect(height([x,z],road),[f,x,z].join(":")).toBeCloseTo(.025,4);
   expect(y).toBeCloseTo(.045,4);
  }
 }
 const sourceAndNew=[...raw.flatMap(x=>tris(x)),...record(d,"culture.publicCrossing.lip."),...record(d,"culture.publicCrossing.standingMargin."),...record(d,"culture.publicCrossing.streetApron")];
 const [a,b]=baked.axis;const H:number[]=[];
 for(let k=0;k<=122;k++){
  const t=k/122,e=a![0]!*(1-t)+b![0]!*t,n=a![1]!*(1-t)+b![1]!*t;
  H.push(height([e,n],sourceAndNew));
  expect(H[k]!,[k,e,n].join(":")).toBeGreaterThan(.0249);expect(H[k]!).toBeLessThan(.0521);
 }
 expect(H[0]!).toBeCloseTo(.052,4);expect(H.at(-1)!).toBeCloseTo(.052,4);
 expect(Math.min(...H)).toBeCloseTo(.025,4);
 const sides=record(d,"culture.publicCrossing.lip.").flat();
 expect(Math.min(...sides.map(v=>v[1]))).toBeCloseTo(.025,5);
 expect(Math.max(...sides.map(v=>v[1]))).toBeCloseTo(.052,5);
 for(const s of cultureWalkProof.sign)
  expect(height([s.e,s.n],sourceAndNew),s.id).toBeGreaterThan(.0249);
});
it("keeps public details exclusive to the same real game owner throughout all LODs",()=>{
 expect(southCrossingCells.has(cultureWalkCell)).toBe(true);
 const src:AreaTile[]=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+cultureWalkCell+".json","utf8")).tiles;
 const digest=(d:Survey)=>createHash("sha256").update(d.model().meshes.flatMap(m=>(m.surfaces??[])
  .filter(s=>s.part.startsWith("culture.publicCrossing.")).map(s=>JSON.stringify([m.material,s.part,tris(m,s.firstIndex,s.indexCount)]))).sort().join("\n")).digest("hex");
 for(const lod of ["near","mid","far"] as const){
  const a=new Survey(lod),b=new Survey(lod);
  expect(drawSouthCrossings(a,areaTiles).cultureZebraBars).toBe(7);
  expect(drawSouthCrossings(b,src,cultureWalkCell).cultureZebraBars).toBe(7);
  expect(digest(a)).toBe(digest(b));
 }
 const other=new Survey("near");
 expect(drawSouthCrossings(other,areaTiles,"x3-z-2").cultureZebraBars).toBe(0);
 expect(record(other,"culture.publicCrossing.")).toHaveLength(0);
});
