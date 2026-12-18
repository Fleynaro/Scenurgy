import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import type {GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";
import {Survey,type LOD,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {drawSadovoeRingCorridor} from "../../asset-packs/real-cities/perm/kondratovo/chunks/sadovoe-ring-corridor";
import {drawSouthCrossings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings";
import {eastFootway,eastTile,ringDate,ringManhole,ringRoad,ringAt,ringTrees,ringWitnesses,westFootway,westTile} from "../../asset-packs/real-cities/perm/kondratovo/chunks/sadovoe-ring-corridor/survey";

type Tri=readonly[XZ,XZ,XZ];
const v=(m:GalleryMesh,i:number):XZ=>[m.positions[i*3]!,m.positions[i*3+2]!];
function triangles(m:GalleryMesh,a=0,N=m.indices.length):Tri[]{
 const out:Tri[]=[];
 for(let i=a;i<a+N;i+=3)out.push([v(m,m.indices[i]!),v(m,m.indices[i+1]!),v(m,m.indices[i+2]!)]);
 return out;
}
function contains(t:Tri,p:XZ){
 const side=([x,n]:XZ,[e,z]:XZ)=>((e-x)*(p[1]-n)-(z-n)*(p[0]-x))/Math.hypot(e-x,z-n);
 const q=[side(t[0],t[1]),side(t[1],t[2]),side(t[2],t[0])];
 return q.every(x=>x>=-.004)||q.every(x=>x<=.004);
}
const flatten=(m:GalleryModel)=>m.meshes.flatMap(x=>(x.surfaces??[]).filter(s=>s.part.startsWith("sadovoe.link."))
 .map(s=>[s.part,x.material,Array.from(x.indices.slice(s.firstIndex,s.firstIndex+s.indexCount),i=>[x.positions[i*3],x.positions[i*3+1],x.positions[i*3+2]])])).map(a=>JSON.stringify(a)).sort();
const ringOnly=(tile:string,records:readonly string[])=>areaTiles.filter(t=>t.key===tile).map(t=>({...t,buildings:[],
 streets:t.streets.filter(f=>records.includes(f.id))}));

it("makes one continuous measured sidewalk between the two actual source nodes",()=>{
 const w=ringOnly(westTile,[westFootway]),e=ringOnly(eastTile,[eastFootway]);
 const d=new Survey("near");const f=drawSadovoeRingCorridor(d,areaTiles);
 expect(f.ringFootwayM2).toBeCloseTo(31.644,3);
 expect(f.ringFanM2).toBeCloseTo(23.28,3);
 expect(f.ringArchiveJoinM2).toBeCloseTo(.26,3);
 expect(ringDate).toBe("2025-09-15");expect(ringWitnesses).toHaveLength(4);
 const original=archiveDistrict([...w,...e],new Set(),false).meshes;
 const supplement=d.model().meshes.filter(x=>x.part==="realcity.footwayLinkPaving");
 expect(supplement).toHaveLength(1);
 const t=[...original,...supplement].flatMap(x=>triangles(x));
 const path=[[223.57,-361.75],[227.1,-361.52],[234,-362.08],[243.61,-363.09]] as const;
 for(let i=1;i<path.length;i++){
  const [x,n]=path[i-1]!,[e,z]=path[i]!;
  for(let j=0;j<=10;j++){
   const a=j/10,p:XZ=[x+(e-x)*a,n+(z-n)*a];
   expect(t.some(g=>contains(g,p)),p.join(",")).toBe(true);
  }
 }
 const geometry=drawSadovoeRingCorridor(new Survey("near"),w);
 expect(geometry.ringFootwayM2).toBe(0);expect(geometry.ringFanM2).toBe(0);
});
it("keeps surface wear on the original asphalt and the curb outside the actual driveway",()=>{
 const d=new Survey("near");drawSadovoeRingCorridor(d,areaTiles);
 const m=archiveDistrict([...ringOnly(westTile,[ringRoad]),...ringOnly(eastTile,[ringRoad])],new Set(),false);
 const base=m.meshes.flatMap(t=>triangles(t));
 expect(base.some(tr=>contains(tr,[ringManhole.e,ringManhole.n]))).toBe(true);
 let fields=0;
 for(const b of d.model().meshes)for(const s of b.surfaces??[]){
  if(s.partType==="real-cities:asphaltWear"){
   for(const t of triangles(b,s.firstIndex,s.indexCount))
    for(const p of t)expect(base.some(tr=>contains(tr,p)),p.join(",")).toBe(true);
   fields++;
  }
  if(s.part.startsWith("sadovoe.link.south")&&s.part.includes(".curb.")){
   const all=triangles(b,s.firstIndex,s.indexCount).flat();
   expect(all.every(([e])=>e<235.80||e>246.96)).toBe(true);
  }
 }
 expect(fields).toBeGreaterThan(12);
 expect(base.some(t=>contains(t,ringAt(250)))).toBe(true);
});
it("uses four varied rooted crowns, two confirmed lamp locations and one 2025 sign stack in every LOD",()=>{
 const total:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const d=new Survey(lod),stats=drawSadovoeRingCorridor(d,areaTiles);
  expect(stats).toMatchObject({ringTrees:4,ringBushes:3,ringLamps:2,ringBoards:2,ringServiceCovers:1});
  const model=d.model();
  total[lod]=model.meshes.reduce((n,m)=>n+m.indices.length/3,0);
  const foliage=model.meshes.flatMap(m=>(m.surfaces??[]).filter(q=>q.part.startsWith("sadovoe.link.tree.")&&q.partType==="real-cities:leafCluster").map(q=>({m,q})));
  for(const p of ringTrees){
   const c=foliage.filter(({q})=>q.part.startsWith("sadovoe.link.tree."+p.id+"."));
   expect(c.length).toBeGreaterThan(3);
   const ys=c.flatMap(({m,q})=>Array.from(m.indices.slice(q.firstIndex,q.firstIndex+q.indexCount),i=>m.positions[i*3+1]!));
   expect(Math.min(...ys)).toBeGreaterThan(p.firstLeaf);
   expect(Math.max(...ys)).toBeCloseTo(p.height,1);
  }
  const surfaces=model.meshes.flatMap(m=>m.surfaces??[]);
  expect(surfaces.filter(q=>q.part==="sadovoe.link.warning.children.post")).toHaveLength(1);
  expect(surfaces.some(q=>q.part.startsWith("sadovoe.link.warning.hump.plate"))).toBe(true);
 }
 expect(total.near).toBeGreaterThan(total.mid);expect(total.mid).toBeGreaterThan(total.far);expect(total.near).toBeLessThan(6500);
});
it("draws the same native surfaces from the fixed pair of clipped real game cells with no duplicates",()=>{
 const full=new Survey("near");drawSadovoeRingCorridor(full,areaTiles);
 const before=flatten(full.model()),s=[];
 for(const cell of ["x2-z-4","x3-z-4"]){
  const a:AreaTile[]=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+cell+".json","utf8")).tiles;
  const d=new Survey("near");drawSouthCrossings(d,a,cell);s.push(...flatten(d.model()));
 }
 expect(s.sort()).toEqual(before);
});
