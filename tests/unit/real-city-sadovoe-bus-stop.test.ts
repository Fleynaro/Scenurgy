import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {Survey,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {drawSadovoeBusStop,sadovoeBusEvidence,sadovoeBusPart,sadovoeBusStopCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-bus-stop";

type Tri=readonly [XYZ,XYZ,XYZ];
const source=areaTiles.find(t=>t.key===sadovoeBusEvidence.tile)!;
const asset="asset-packs/real-cities/perm/kondratovo";
const ownerData=JSON.parse(readFileSync(`${asset}/stream-data/cells/${sadovoeBusStopCell}.json`,"utf8")) as {tiles:AreaTile[]};
const tuple=(m:GalleryMesh,i:number):XYZ=>[m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!];
function tris(mesh:GalleryMesh,start=0,count=mesh.indices.length):Tri[]{
 const records:Tri[]=[];
 for(let i=start;i<start+count;i+=3)
  records.push([tuple(mesh,mesh.indices[i]!),tuple(mesh,mesh.indices[i+1]!),tuple(mesh,mesh.indices[i+2]!)]);
 return records;
}
function parts(mesh:readonly GalleryMesh[],key:string,exact=false){
 return mesh.flatMap(m=>m.surfaces?.filter(s=>exact?s.part===sadovoeBusPart+key:s.part.startsWith(sadovoeBusPart+key))
  .flatMap(r=>tris(m,r.firstIndex,r.indexCount))??[]);
}
function elevation([x,z]:XZ,[a,b,c]:Tri):number|undefined{
 const det=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
 if(Math.abs(det)<1e-7)return undefined;
 const X=x-c[0],Z=z-c[2],u=((b[2]-c[2])*X+(c[0]-b[0])*Z)/det,v=((c[2]-a[2])*X+(a[0]-c[0])*Z)/det,w=1-u-v;
 if(Math.min(u*Math.hypot(b[0]-c[0],b[2]-c[2]),v*Math.hypot(a[0]-c[0],a[2]-c[2]),w*Math.hypot(a[0]-b[0],a[2]-b[2]))<-.0022)return undefined;
 return a[1]*u+b[1]*v+c[1]*w;
}
const level=(p:XZ,g:readonly Tri[])=>Math.max(...g.map(t=>elevation(p,t)??-Infinity));
function samples(input:readonly XZ[]):XZ[]{
 return input.slice(1).flatMap(([e,n],i)=>{
  const [E,N]=input[i]!,count=Math.max(2,Math.ceil(Math.hypot(e-E,n-N)*22));
  return Array.from({length:count+1},(_,j)=>[E+(e-E)*j/count,N+(n-N)*j/count] as XZ);
 });
}
const drop=(a:Tri):XZ=>[(a[0][0]+a[1][0]+a[2][0])/3,(a[0][2]+a[1][2]+a[2][2])/3];
const newMeshes=()=>{
 const b=new Survey("near"),facts=drawSadovoeBusStop(b,areaTiles);
 return {facts,meshes:b.model().meshes};
};
const raw=(k:"road"|"walk"|"parking"|"green")=>archiveDistrict(
 [{...source,buildings:[],streets:source.streets.filter(f=>f.kind===k)}],new Set(),false).meshes.flatMap(m=>tris(m));

it("assembles one photo-confirmed 2025 stop, both open bays, two benches, and independent notice board and road flag",()=>{
 const {facts,meshes}=newMeshes();
 expect(sadovoeBusEvidence.witnesses).toHaveLength(4);
 expect(facts).toEqual({busShelters:1,busBenches:2,busStopFlags:1,busStopPlatformM2:92.395,busStopBayM2:79.963});
 expect(parts(meshes,"bench.0.seat",true)).toHaveLength(12);
 expect(parts(meshes,"bench.1.seat",true)).toHaveLength(12);
 expect(parts(meshes,"roof.cover")).toHaveLength(2);
 expect(parts(meshes,"rear.sheets")).toHaveLength(12);
 expect(parts(meshes,"front.midPost")).toHaveLength(24);
 expect(parts(meshes,"flag.plate")).toHaveLength(12);
 expect(parts(meshes,"roof.centralA.bar")).toHaveLength(2);
 expect(parts(meshes,"information.post")).toHaveLength(24);
 expect(parts(meshes,"lettering.right")).not.toHaveLength(0);
 const front=parts(meshes,"roof.frontFascia").flat();
 const hi=Math.max(...front.map(p=>p[1]));expect(hi).toBeCloseTo(2.54);
 const ground=parts(meshes,"platform");
 for(const [p,m] of [[sadovoeBusEvidence.center,"roof"],[sadovoeBusEvidence.information,"notice"],[sadovoeBusEvidence.flag,"flag"]] as const)
  expect(level([p[0]!,p[1]!],ground),m).toBeCloseTo(.052);
});

it("retains a connected existing walk to the front and extends the main road only to its observed boarding kerb",()=>{
 const {meshes}=newMeshes();
 const platform=parts(meshes,"platform"),bay=parts(meshes,"bay");
 const walk=raw("walk"),road=raw("road"),lot=raw("parking"),green=raw("green");
 const keep=[...road,...walk,...lot,...green];
 // Any microscopic mesh overlap at the source seam is limited by millimetre rounding.
 for(const triangle of [...platform,...bay])
  expect(level(drop(triangle),keep)).toBe(-Infinity);
 const path=samples([[408.62,-237.97],[411.65,-237.24],[411.53,-235.63],[410,-233.10],[407.25,-228.87]]);
 expect(path.length).toBeGreaterThan(235);
 for(const point of path)expect(level(point,[...platform,...walk])).toBeCloseTo(.052,4);
 const drive=samples([[411.75,-229.75],[415,-228.3],[418.2,-228.0]]);
 expect(level(drive[0]!,bay)).toBeCloseTo(.025,4);
 expect(level(drive.at(-1)!,road)).toBeCloseTo(.025,4);
 for(const point of drive)expect(level(point,[...bay,...road])).toBeCloseTo(.025,4);
 // The only raised strip is on the observed carriageway-facing kerb, not across the path.
 const curbs=parts(meshes,"curb.");
 for(const point of path)expect(level(point,curbs)).toBe(-Infinity);
});

it("keeps full and streamed ground/fixtures identical at every LOD, never spawning in another game cell or with missing archive support",()=>{
 for(const lod of ["near","mid","far"] as const){
  const full=new Survey(lod),cell=new Survey(lod),other=new Survey(lod),missing=new Survey(lod);
  const a=drawSadovoeBusStop(full,areaTiles),b=drawSadovoeBusStop(cell,ownerData.tiles,sadovoeBusStopCell);
  expect(b).toEqual(a);expect(b.busShelters).toBe(1);
  expect(cell.model()).toEqual(full.model());
  expect(drawSadovoeBusStop(other,areaTiles,"x3-z-3").busShelters).toBe(0);
  expect(drawSadovoeBusStop(missing,[{...source,streets:source.streets.filter(f=>f.id!==sadovoeBusEvidence.walk)}])).toEqual({
   busShelters:0,busBenches:0,busStopFlags:0,busStopPlatformM2:0,busStopBayM2:0,
  });
  expect(other.model().meshes).toHaveLength(0);
  expect(missing.model().meshes).toHaveLength(0);
 }
});
