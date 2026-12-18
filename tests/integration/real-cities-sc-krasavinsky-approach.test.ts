import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import rawW from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z-2.json";
import rawE from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x1-z-2.json";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/krasavinsky-approach.json";
import {drawKrasavinskyApproach as draw,krasavinskyApproachCells as cells,krasavinskyApproachEvidence as evidence,krasavinskyCrossingAxis as axis} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/krasavinsky-approach";

type P=readonly[number,number];
type Tri=readonly [P,P,P];
type Shape={v:number[][];ix:number[]};
const a2=(a:P,b:P,c:P)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const area=(t:Tri)=>Math.abs(a2(...t))*.5;
function unpack(s:Shape):Tri[]{const m:Tri[]=[];for(let i=0;i<s.ix.length;i+=3){
 const at=(j:number):P=>{const [x,z]=s.v[s.ix[i+j]!]!;return [x!/1000,z!/1000];};m.push([at(0),at(1),at(2)]);}
 return m;
}
function has(t:Tri,p:P,pad=.0008){
 const scores=t.map((a,i)=>a2(a,t[(i+1)%3]!,p));
 return Math.min(...scores)>=-pad||Math.max(...scores)<=pad;
}
function overlap(a:Tri,b:Tri){
 for(const q of [a,b])for(const [i,t] of q.entries()){
  const u=q[(i+1)%3]!,len=Math.hypot(u[0]-t[0],u[1]-t[1]),proj=(p:P)=>(p[0]*(u[1]-t[1])-p[1]*(u[0]-t[0]))/len;
  const A=a.map(proj),B=b.map(proj);
  if(Math.max(...A)<=Math.min(...B)+1.e-5||Math.max(...B)<=Math.min(...A)+1.e-5)return false;
 }
 return true;
}
const natives=[...buildSurfaces(survey,undefined,"near").meshes,
 ...[rawW,rawE].flatMap(c=>archiveDistrict(c.tiles as unknown as AreaTile[],new Set(),false,undefined,false,true).meshes)];
function sourceTop(kind:string):Tri[]{
 const out:Tri[]=[];
 for(const m of natives){if(!m.part.endsWith("/"+kind))continue;
  for(let i=0;i<m.indices.length;i+=3){
   const ps=[0,1,2].map(j=>m.indices[i+j]!*3),at=(k:number):P=>[m.positions[ps[k]!]!,m.positions[ps[k]!+2]!],t:Tri=[at(0),at(1),at(2)];
   if(ps.some(i=>m.positions[i+1]!>.49)||t.every(p=>p[0]<65)||t.every(p=>p[0]>146)||t.every(p=>p[1]<-172)||t.every(p=>p[1]>-108)||area(t)<.000024)continue;
   out.push(t);
  }
 }
 return out;
}
const ap=(j:"asphalt"|"northWing"|"entry")=>cells.flatMap(c=>unpack(data.cells[c][j]));
const meshCount=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
const surfaces=(s:Survey)=>new Set(s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part)));

describe("Krasavinsky public street, approach and shop entrance",()=>{
 it("ties the same two streamed cells to the source asphalt and entrance with no duplicate top surface",()=>{
  expect(new Set(evidence.stations).size).toBe(4);
  expect(evidence.street).toBe("20308041");expect(evidence.walkIds).toEqual(["14675995","2151711","1701606"]);
  const old=tile.streets.find(s=>s.id===axis);
  expect(old?.lines).toEqual([[[11559,-13375],[11528,-14264]]]);
  const a=ap("asphalt"),n=ap("northWing"),e=ap("entry"),added=[...a,...n,...e];
  expect(a.reduce((s,p)=>s+area(p),0)).toBeCloseTo(851.26,0);
  expect(n.reduce((s,p)=>s+area(p),0)).toBeCloseTo(15.94,1);
  expect(e.reduce((s,p)=>s+area(p),0)).toBeCloseTo(20.25,1);
  const oldGround=["roads","walks","greens","parking"].flatMap(sourceTop);
  expect(oldGround.length).toBeGreaterThan(55);
  const building=tile.buildings.find(g=>g.id===evidence.group)!;
  // Test against all market volumes, not merely the archive ground projection.
  const fronts=building.parts.flatMap(p=>p.polys).flatMap(p=>{const q=p.rings.flat();return Array.from({length:p.roof.length/3},(_,k)=>{
   const at=(j:number):P=>{const v=q[p.roof[k*3+j]!]!;return [v[0]!/100,v[1]!/100];};return [at(0),at(1),at(2)] as const;
  });});
  for(const [i,p] of added.entries()){
   expect([...oldGround,...fronts,...added.slice(0,i)].some(v=>overlap(p,v))).toBe(false);
  }
  const seam=(k:typeof cells[number])=>[...new Set(data.cells[k].asphalt.v.filter(p=>p[0]===96000).map(p=>p[1]))].sort();
  expect(seam(cells[0])).not.toHaveLength(0);expect(seam(cells[0])).toEqual(seam(cells[1]));
  const route=data.entryToCrossing,skin=[...added,...sourceTop("roads"),...sourceTop("walks")];
  for(let k=1;k<route.length;k++)for(let j=0;j<=16;j++){
   const a=route[k-1]!,b=route[k]!,f=j/16,q:P=[a[0]!+(b[0]!-a[0]!)*f,a[1]!+(b[1]!-a[1]!)*f];
   expect(skin.some(t=>has(t,q,.005))).toBe(true);
  }
 });
 it("places nine worn painted stripes on continuous asphalt without moving the archived crossing or narrowing the path",()=>{
  const roads=sourceTop("roads"),ground=[...roads,...ap("asphalt"),...ap("northWing")],bands=data.bands.map(unpack);
  expect(bands).toHaveLength(9);
  for(const part of bands){
   expect(part.reduce((s,p)=>s+area(p),0)).toBeGreaterThan(1.25);
   for(const a of part){
    const sample=(w:readonly number[]):P=>[a[0][0]*w[0]!+a[1][0]*w[1]!+a[2][0]*w[2]!,a[0][1]*w[0]!+a[1][1]*w[1]!+a[2][1]*w[2]!];
    for(const w of [[.33,.33,.34],[.10,.10,.80],[.1,.8,.1],[.8,.1,.1]])expect(ground.some(t=>has(t,sample(w),.0025))).toBe(true);
   }
  }
  const drawCell=new Survey("near");draw(drawCell,rawE.tiles as unknown as AreaTile[],cells[1]);
  const parts=surfaces(drawCell);
  expect([...parts].filter(k=>k.includes(".zebra."))).toHaveLength(9);
  expect([...parts].filter(k=>k.includes(".sign")&&k.endsWith(".post"))).toHaveLength(2);
  expect([...parts].filter(k=>k.includes(".bollard"))).toHaveLength(4);
  // All four feet are on the forecourt, but kept off the road and the two
  // deliberate lines of crossing/access paint. The buffer is at ground level.
  for(const [x,z,r] of data.bollards)for(let k=0;k<8;k++){
   const q:P=[x!+r!*Math.cos(k*Math.PI/4),z!+r!*Math.sin(k*Math.PI/4)];
   expect(ground.some(t=>has(t,q))).toBe(true);expect(roads.some(t=>has(t,q))).toBe(false);
   expect(bands.flat().some(t=>has(t,q))).toBe(false);
  }
 });
 it("keeps all extra geometry cell-local with unchanged coarse plans and reduced detail at distance",()=>{
  const measures:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),w=new Survey(lod),e=new Survey(lod),other=new Survey(lod);
   draw(s,[tile] as unknown as AreaTile[]);draw(w,rawW.tiles as unknown as AreaTile[],cells[0]);
   draw(e,rawE.tiles as unknown as AreaTile[],cells[1]);draw(other,rawE.tiles as unknown as AreaTile[],"x1-z-3");
   expect(meshCount(other)).toBe(0);
   expect(meshCount(w)).toBeGreaterThan(15);expect(meshCount(e)).toBeGreaterThan(100);
   expect(meshCount(s)).toBe(meshCount(w)+meshCount(e));
   expect([...surfaces(w)].some(k=>k.includes(".bollard")||k.includes(".sign")||k.includes(".zebra"))).toBe(false);
   for(const [p,id] of [[w,cells[0]],[e,cells[1]]] as const){
    const x0=id===cells[0]?0:96;
    for(const m of p.model().meshes)for(let i=0;i<m.positions.length;i+=3){expect(m.positions[i]!).toBeGreaterThanOrEqual(x0-.0002);expect(m.positions[i]!).toBeLessThanOrEqual(x0+96.0002);}
   }
   measures.push(meshCount(s));
  }
  expect(measures[0]).toBeLessThan(1500);expect(measures[2]).toBeLessThan(measures[0]!*.62);
 });
});
