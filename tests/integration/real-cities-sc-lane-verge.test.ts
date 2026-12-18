import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import rawW from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z-3.json";
import rawE from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x1-z-3.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import footprints from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/lane2293416-verge.json";
import {scLane2293416Evidence as ref,southCentralLaneCells as cells,drawSouthCentralLane} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/lane2293416-verge";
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
const native=[...buildSurfaces(survey,undefined,"near").meshes,...[rawW,rawE].flatMap(c=>archiveDistrict(c.tiles as unknown as AreaTile[],new Set(),false,undefined,false,true).meshes)];
function sourceTop(kind?:string):P[][]{
 const out:P[][]=[];for(const m of native){if(kind&&!m.part.endsWith("/"+kind))continue;for(let i=0;i<m.indices.length;i+=3){
  const k=[0,1,2].map(j=>m.indices[i+j]!*3);if(k.some(t=>m.positions[t+1]!>.49))continue;
  const p=k.map(t=>[m.positions[t]!,m.positions[t+2]!] as const);
  if(p.every(t=>t[0]<61)||p.every(t=>t[0]>180)||p.every(t=>t[1]<-232)||p.every(t=>t[1]>-207)||area(p)<.000024)continue;
  out.push(p);
 }}return out;
}
function edgeDistance(t:readonly P[],q:P){return Math.min(...t.map((a,i)=>{const b=t[(i+1)%t.length]!,dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(a[0]+u*dx-q[0],a[1]+u*dz-q[1]);}));}
const pavement=cells.flatMap(i=>unpack(data.cells[i].walk));
const lawn=cells.flatMap(i=>unpack(data.cells[i].grass));

describe("SC 2293416 | real continuous residential footway and surveyed green frontage",()=>{
 it("fills genuinely uncovered ground only, preserving the original road, short paths and mapped lawn",()=>{
  expect(ref.road).toBe("2293416");expect(new Set(ref.stations).size).toBe(6);expect(new Set(ref.approachSources).size).toBe(8);
  expect(pavement.reduce((a,t)=>a+area(t),0)).toBeCloseTo(186.17,0);expect(lawn.reduce((a,t)=>a+area(t),0)).toBeGreaterThan(325);
  const old=sourceTop();expect(old.length).toBeGreaterThan(35);
  for(const a of [...pavement,...lawn])for(const b of old)expect(intersects(a,b)).toBe(false);
  for(const a of pavement)for(const b of lawn)expect(intersects(a,b)).toBe(false);
 });
 it("keeps the connected walk across the streaming edge and serves all eight actual approaches",()=>{
  const existing=sourceTop("walks"),full=existing.concat(pavement);
  const north=(x:number)=>x<=120.36?-220.77+(x-58.42)*(-5.08)/61.94:-225.85+(x-120.36)*(-4.12)/64.44;
  for(let x=63;x<178;x+=.29){const a:P=[x,north(x)+2.953];expect(full.some(t=>face(t,a)||edgeDistance(t,a)<.014)).toBe(true);}
  const x=96,z=north(x)+2.96;for(const id of cells)expect(unpack(data.cells[id].walk).some(t=>face(t,[x,z]))).toBe(true);
  for(const [x,z,e,n] of data.mappedLinks.map(ln=>ln.slice(0,4).map(Number))){
   const a:P=[x!+(e!-x!)*.55,z!+(n!-z!)*.55];expect(pavement.some(t=>face(t,a))).toBe(true);
  }
 });
 it("owns each plant exactly once, keeps the low foliage out of the walking line and provides restrained LOD counts",()=>{
  const triangles=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
  const north=(x:number)=>x<=120.36?-220.77+(x-58.42)*(-5.08)/61.94:-225.85+(x-120.36)*(-4.12)/64.44;
  const house=footprints.buildings.find(o=>o.id===ref.building)!;
  const walls=house.parts.flatMap(o=>o.polys.map(p=>p.rings[0]!.map(v=>[v[0]!/100,v[1]!/100] as const)));
  const insideWall=(x:number,z:number)=>walls.some(r=>{let b=false;for(let i=0;i<r.length;i++){const a=r[i]!,q=r[(i+1)%r.length]!;if((a[1]>z)!==(q[1]>z)&&x<(q[0]-a[0])*(z-a[1])/(q[1]-a[1])+a[0])b=!b;}return b;});
  const lods=["near","mid","far"] as const;const counts:number[]=[];
  for(const lod of lods){
   const all=new Survey(lod),edge=new Survey(lod);drawSouthCentralLane(all);drawSouthCentralLane(edge,"x1-z-4");
   expect(triangles(edge)).toBe(0);
   const sum=cells.reduce((n,id)=>{const s=new Survey(lod);drawSouthCentralLane(s,id);return n+triangles(s);},0);
   expect(sum).toBe(triangles(all));counts.push(sum);
   for(const m of all.model().meshes){for(const r of m.surfaces??[]){if(!r.part.includes(".plant."))continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
     const k=m.indices[i]!*3,x=m.positions[k]!,y=m.positions[k+1]!,z=m.positions[k+2]!;
     expect(Number.isFinite(x+y+z)).toBe(true);
     if(y<2.34)expect(z).toBeGreaterThan(north(x)+3.79);
     expect(insideWall(x,z)).toBe(false);
    }
   }}
  }
  expect(counts[0]).toBeLessThan(26000);expect(counts[2]).toBeLessThan(counts[0]!*.49);
 });
});
