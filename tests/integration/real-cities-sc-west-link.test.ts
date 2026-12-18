import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import rawW from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-1-z-3.json";
import rawS from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-1-z-4.json";
import rawN from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z-3.json";
import rawE from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z-4.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/karl-marx-west-link.json";
import {southCentralWestCells as cells,drawSouthCentralWestLink,scWestLinkEvidence as evidence,drawScWestLinkGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/karl-marx-west-link";
type P=readonly[number,number];
const area=(t:readonly P[])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]*b[1]-a[1]*b[0];},0))*.5;
const side=(a:P,b:P,c:P)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function face(p:readonly P[],q:P){const v=p.map((a,i)=>side(a,p[(i+1)%p.length]!,q));return Math.min(...v)>=-.001||Math.max(...v)<=.001;}
function intersects(a:readonly P[],b:readonly P[]){
 for(const p of [a,b])for(const [i,t] of p.entries()){const u=p[(i+1)%p.length]!,project=(v:P)=>v[0]*(u[1]-t[1])-v[1]*(u[0]-t[0]),A=a.map(project),B=b.map(project);
  if(Math.max(...A)<Math.min(...B)+1e-6||Math.max(...B)<Math.min(...A)+1e-6)return false;}
 return true;
}
type R={v:number[][];ix:number[]};
function unpack(a:R):P[][]{const rows:P[][]=[];for(let i=0;i<a.ix.length;i+=3)rows.push(a.ix.slice(i,i+3).map(j=>{const p=a.v[j]!;return [p[0]!/1000,p[1]!/1000];}));return rows;}
const native=[...buildSurfaces(survey,undefined,"near").meshes,...[rawW,rawS,rawN,rawE].flatMap(c=>archiveDistrict(c.tiles as unknown as AreaTile[],new Set(),false,undefined,false,true).meshes)];
function sourceTop(kind?:string):P[][]{
 const out:P[][]=[];for(const m of native){if(kind&&!m.part.endsWith("/"+kind))continue;for(let i=0;i<m.indices.length;i+=3){
  const k=[0,1,2].map(j=>m.indices[i+j]!*3);if(k.some(t=>m.positions[t+1]!>.49))continue;
  const p=k.map(t=>[m.positions[t]!,m.positions[t+2]!] as const);
  if(p.every(t=>t[0]<-24)||p.every(t=>t[0]>28)||p.every(t=>t[1]<-316)||p.every(t=>t[1]>-212)||area(p)<.000024)continue;
  out.push(p);
 }}return out;
}
const pavement=cells.flatMap(i=>unpack(data.cells[i].walk));
const link=cells.flatMap(i=>unpack(data.cells[i].approach));
function lineDistance(p:P,a:P,b:P){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);}
const edge=(t:readonly P[],v:P)=>Math.min(...t.map((a,i)=>lineDistance(v,a,t[(i+1)%t.length]!)));
describe("SC Karl Marx west | both junctions, supported original tree belt",()=>{
 it("joins the north and south street along the source green gap, without drawing over a single native surface",()=>{
  expect(new Set(evidence.stations).size).toBe(8);expect(evidence.road).toBe("11852634");
  expect(evidence.joins).toEqual(["2293599","2293416"]);
  expect(pavement.reduce((a,t)=>a+area(t),0)).toBeCloseTo(157.046,0);expect(link.reduce((a,t)=>a+area(t),0)).toBeGreaterThan(16);
  const old=sourceTop();expect(old.length).toBeGreaterThan(100);
  for(const a of [...pavement,...link])for(const b of old)expect(intersects(a,b)).toBe(false);
  for(const a of pavement)for(const b of link)expect(intersects(a,b)).toBe(false);
  const stations=data.centres.map(p=>[p[0]!,p[1]!] as const);
  for(let i=1;i<stations.length;i++){const a=stations[i-1]!,b=stations[i]!;
   for(let j=1;j<16;j++){const t=j/16,q:P=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];expect(pavement.some(p=>face(p,q)||edge(p,q)<.024)).toBe(true);}
  }
  const i=stations.findIndex(v=>v[1]<-288),a=stations[i-1]!,b=stations[i]!,t=(-288-a[1])/(b[1]-a[1]);
  const q:P=[a[0]+(b[0]-a[0])*t,-288];
  for(const c of cells.slice(0,2))expect(unpack(data.cells[c].walk).some(p=>face(p,q))).toBe(true);
  for(const tip of [stations[0]!,stations.at(-1)!]){
   expect(Math.min(...sourceTop("roads").map(p=>face(p,tip)?0:edge(p,tip)))).toBeLessThan(.44);
  }
  const s=new Survey("near");drawScWestLinkGround(s);
  for(const m of s.model().meshes)for(let i=1;i<m.positions.length;i+=3)expect(m.positions[i]).toBeGreaterThanOrEqual(.0249);
 });
 it("keeps all stems on the old mapped lawn and keeps large objects clear of the existing roads",()=>{
  const turf=sourceTop("greens"),drive=sourceTop("roads");
  expect(data.trees).toHaveLength(10);
  for(const item of [...data.trees,data.lamp]){const p:P=[item[0]!,item[1]!];expect(turf.some(t=>face(t,p))).toBe(true);expect(drive.some(t=>face(t,p))).toBe(false);expect(Math.min(...pavement.map(t=>edge(t,p)))).toBeGreaterThan(.78);}
  const allCounts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const count=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
   const p=new Survey(lod),bad=new Survey(lod);drawSouthCentralWestLink(p);drawSouthCentralWestLink(bad,"x1-z-3");expect(count(bad)).toBe(0);
   expect(count(p)).toBe(cells.reduce((n,cell)=>{const s=new Survey(lod);drawSouthCentralWestLink(s,cell);return n+count(s);},0));
   allCounts.push(count(p));
   // Any lowest physical parts crossing the path would fail, even if a wide
   // branch overhangs its neighbour above head height.
   for(const m of p.model().meshes)for(const r of m.surfaces??[]){if(!/trunk|stem|understory|lamp/.test(r.part))continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
     const k=m.indices[i]!*3;if(m.positions[k+1]!<2.30){
      const xy:P=[m.positions[k]!,m.positions[k+2]!];
      if(pavement.some(p=>face(p,xy)))throw Error("Low part inside the walking space: "+r.part);
     }
    }
   }
  }
  expect(allCounts[0]).toBeLessThan(27500);expect(allCounts[2]).toBeLessThan(allCounts[0]!*.46);
 });
});
