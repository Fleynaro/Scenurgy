import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import rawW from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x1-z-4.json";
import rawE from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z-4.json";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/sadovoe-west-public-link.json";
import {drawSadovoeWestPublicLink as draw,sadovoeWestPublicCells as cells,sadovoeWestPublicEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/sadovoe-west-public-link";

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
   if(ps.some(i=>m.positions[i+1]!>.49)||t.every(p=>p[0]<95)||t.every(p=>p[0]>202)||t.every(p=>p[1]<-377)||t.every(p=>p[1]>-341)||area(t)<.000024)continue;
   out.push(t);
  }
 }
 return out;
}
const ap=(j:"northWalk"|"roadMouth"|"soil"|"leafEdge")=>cells.flatMap(c=>unpack(data.cells[c][j]));
const meshCount=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
const surfaces=(s:Survey)=>new Set(s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part)));

describe("Sadovoe west public ring link",()=>{
 it("continues the real roadside profile across the existing drives without another road, sidewalk, lawn or building layer",()=>{
  expect(new Set(evidence.stations).size).toBe(4);
  expect(evidence.road).toBe("11852634");expect(evidence.drives).toEqual(["14818774","7830579"]);
  expect(evidence.southWalk).toBe("14227920");
  const old=tile.streets.find(s=>s.id===evidence.road);
  expect(old?.lines?.some(l=>l.some(v=>v[0]===16322&&v[1]===-36270))).toBe(true);
  const a=ap("northWalk"),r=ap("roadMouth"),g=ap("soil"),added=[...a,...r,...g];
  expect(a.reduce((s,p)=>s+area(p),0)).toBeCloseTo(195.413,1);
  expect(r.reduce((s,p)=>s+area(p),0)).toBeCloseTo(88.720,1);
  expect(g.reduce((s,p)=>s+area(p),0)).toBeCloseTo(111.037,1);
  const oldGround=["roads","walks","greens","parking"].flatMap(sourceTop);
  expect(oldGround.length).toBeGreaterThan(55);
  for(const [i,p] of added.entries())expect([...oldGround,...added.slice(0,i)].some(v=>overlap(p,v))).toBe(false);
  const seam=(k:typeof cells[number])=>[...new Set(data.cells[k].northWalk.v.filter(p=>p[0]===192000).map(p=>p[1]))].sort();
  expect(seam(cells[0])).not.toHaveLength(0);expect(seam(cells[0])).toEqual(seam(cells[1]));
  const route=data.northRoute,skin=[...a,...r,...sourceTop("roads"),...sourceTop("walks")];
  const distance=(t:Tri,q:P)=>has(t,q)?0:Math.min(...t.map((a,i)=>{
   const b=t[(i+1)%3]!,dx=b[0]-a[0],dz=b[1]-a[1],f=Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
   return Math.hypot(q[0]-a[0]-f*dx,q[1]-a[1]-f*dz);
  }));
  let max=0;
  for(let k=1;k<route.length;k++)for(let j=0;j<=18;j++){
   const a=route[k-1]!,b=route[k]!,f=j/18,q:P=[a[0]!+(b[0]!-a[0]!)*f,a[1]!+(b[1]!-a[1]!)*f];
   max=Math.max(max,Math.min(...skin.map(t=>distance(t,q))));
  }
  expect(max).toBeLessThan(.10);
 });
 it("keeps all public stems and leaf accumulations off the road and walkway, preserving their source grass pockets",()=>{
  const roads=sourceTop("roads"),walks=sourceTop("walks"),lawn=sourceTop("greens"),protectedGround=[...roads,...walks,...ap("northWalk"),...ap("roadMouth")],leaves=ap("leafEdge");
  expect(data.trees).toHaveLength(10);
  expect(leaves.reduce((s,t)=>s+area(t),0)).toBeCloseTo(28.469,1);
  for(const t of leaves)expect(protectedGround.some(q=>overlap(t,q))).toBe(false);
  for(const [x,z,,,] of data.trees)for(let k=0;k<8;k++){
   const p:P=[x!+.13*Math.cos(k*Math.PI/4),z!+.13*Math.sin(k*Math.PI/4)];
   expect(lawn.some(t=>has(t,p))).toBe(true);expect(protectedGround.some(t=>has(t,p))).toBe(false);
  }
  const [x,z,r]=data.cover;
  for(let i=0;i<8;i++)expect(roads.some(t=>has(t,[x!+r!*Math.cos(i*Math.PI/4),z!+r!*Math.sin(i*Math.PI/4)]))).toBe(true);
  const result=new Survey("near");draw(result,[tile] as unknown as AreaTile[]);
  for(const m of result.model().meshes)for(const range of m.surfaces??[]){
   if(!/Trunk|^.*\.tree[0-9]+\.(stem|base|trunk)|\.outerGreen[0-9]+\.stem/.test(range.part))continue;
   for(let j=range.firstIndex;j<range.firstIndex+range.indexCount;j++){
    const i=m.indices[j]!*3;if(m.positions[i+1]!>2.32)continue;
    expect(protectedGround.some(t=>has(t,[m.positions[i]!,m.positions[i+2]!]))).toBe(false);
   }
  }
 });
 it("keeps each detail with one game-cell owner and packs a simpler Far canopy",()=>{
  const all:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),w=new Survey(lod),e=new Survey(lod),other=new Survey(lod);
   draw(s,[tile] as unknown as AreaTile[]);draw(w,rawW.tiles as unknown as AreaTile[],cells[0]);
   draw(e,rawE.tiles as unknown as AreaTile[],cells[1]);draw(other,rawE.tiles as unknown as AreaTile[],"x2-z-3");
   expect(meshCount(other)).toBe(0);
   expect(meshCount(w)).toBeGreaterThan(150);expect(meshCount(e)).toBeGreaterThan(25);
   expect(meshCount(s)).toBe(meshCount(w)+meshCount(e));
   const treeOwners=(r:Survey)=>[...new Set([...surfaces(r)].map(k=>k.match(/\.tree\d+/)?.[0]).filter(Boolean))];
   expect(treeOwners(w)).toHaveLength(10);expect(treeOwners(e)).toHaveLength(0);
   // Each white-trunk crown has an actual connected centre branch, even in Far.
   const trim=(pattern:RegExp)=>w.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>pattern.test(r.part)).map(r=>{
    const v:number[]=[];for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)v.push(m.positions[m.indices[i]!*3+1]!);
    return {id:r.part.slice(0,r.part.lastIndexOf(".")),lo:Math.min(...v),hi:Math.max(...v)};
   }));
   const lead=trim(/\.leader$/),tips=trim(/\.tip$/);
   const upper=trim(/\.upper$/);
   expect(lead).toHaveLength(4);expect(tips).toHaveLength(4);expect(upper).toHaveLength(4);
   for(const tip of tips){
    const support=lead.find(q=>q.id===tip.id)!,body=upper.find(q=>q.id===tip.id)!;
    expect(support.hi).toBeGreaterThan(tip.lo+.20);expect(body.hi).toBeGreaterThan(tip.lo+.18);
    expect(support.lo).toBeLessThan(body.lo);
   }
   const covers=(r:Survey)=>[...surfaces(r)].filter(k=>k.endsWith(".utilityCover")).length;
   expect(covers(w)).toBe(1);expect(covers(e)).toBe(0);all.push(meshCount(s));
  }
  expect(all[0]).toBeLessThan(26000);expect(all[2]).toBeLessThan(all[0]!*.48);
 });
});
