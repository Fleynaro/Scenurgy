import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {civicPlazaPaving as p,drawScSquareGround,scSquareSeats} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-memorial-ground";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import raw from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z-2.json";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
type P=readonly[number,number];
const area=(t:readonly P[])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]*b[1]-a[1]*b[0];},0))*.5;
function overlaps(a:readonly P[],b:readonly P[]){
 // Strict separating axis test: contact at an edge is allowed, coplanar
 // positive-area intersections with either existing layer are forbidden.
 for(const t of [a,b])for(let i=0;i<3;i++){const x=t[i]!,y=t[(i+1)%3]!,dx=y[0]-x[0],dz=y[1]-x[1];
  const project=(u:P)=>dz*u[0]-dx*u[1],A=a.map(project),B=b.map(project);
  if(Math.max(...A)<=Math.min(...B)+1e-8||Math.max(...B)<=Math.min(...A)+1e-8)return false;}
 return true;
}
describe("SC civic square | contiguous paving without a second copy of the walk",()=>{
 it("has seven disjoint native infill pieces, no duplicated walk, roadway or lawn surface on either baseline layer",()=>{
  const tris:P[][]=[];for(let i=0;i<p.indices.length;i+=3)tris.push(p.indices.slice(i,i+3).map(j=>[p.vertices[j]![0]!/1000,p.vertices[j]![1]!/1000]));
  const total=tris.reduce((sum,t)=>sum+area(t),0);expect(total).toBeGreaterThan(300);expect(total).toBeLessThan(307);expect(p.surfaceAreasM2).toHaveLength(7);
  const old=[...buildSurfaces(survey,undefined,"near").meshes,...archiveDistrict(raw.tiles as unknown as AreaTile[],new Set(),false,undefined,false,true).meshes];
  let checked=0;for(const m of old){const P=m.positions;for(let j=0;j<m.indices.length;j+=3){
   const ids=[0,1,2].map(d=>m.indices[j+d]!*3);if(ids.some(k=>P[k+1]!>.49))continue;const tri=ids.map(k=>[P[k]!,P[k+2]!] as const);
   if(tri.every(q=>q[0]>41)||tri.every(q=>q[0]<11)||tri.every(q=>q[1]>-143)||tri.every(q=>q[1]<-169)||area(tri)<.00003)continue;
   checked++;if(tris.some(t=>overlaps(t,tri)))throw Error("Square duplicated an existing surface: "+m.part);
  }}
  expect(checked).toBeGreaterThan(150);
 });
 it("keeps the two source seats separate, at their own coordinates and readable at distance",()=>{
  expect(new Set(scSquareSeats.map(q=>q.id)).size).toBe(2);for(const lod of ["near","mid","far"] as const){const s=new Survey(lod);drawScSquareGround(s);
   const tags=new Set(s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part));for(const q of scSquareSeats){const key="sc.square3319938995.b"+q.id;expect(tags.has(key+".support")).toBe(true);expect(tags.has(key+(lod==="far"?".seat":".slat"))).toBe(true);}}
 });
});
