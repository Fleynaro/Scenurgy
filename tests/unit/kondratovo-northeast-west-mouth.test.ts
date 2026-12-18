import {describe,expect,it} from "vitest";
import {Survey,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastKamskayaWestMouth as draw,westMouthDetailTiles,westMouthSource as surveyed,northeastKamskayaWestMouthCells as owned} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northeast-kamskaya-west-mouth";
import {drawNortheastKamskayaFrontage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-frontage";
import {drawNortheastPublicEdges} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-public-edges";
import {drawNortheastKamskayaVerges} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-verges";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import data from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z2.json";
import chunk from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";

const tiles=data.tiles as unknown as AreaTile[];
const raw=tiles.find(t=>t.key===surveyed.archiveSheet)!,keep=new Set<string>([surveyed.main,surveyed.side]);
const roads=raw.streets.filter(r=>r.kind==="road"&&keep.has(r.id));
const segs=roads.flatMap(r=>(r.lines??[]).flatMap(w=>w.slice(1).map((b,j)=>{
 const a=w[j]!;return {p:[a[0]/100,a[1]/100] as XZ,q:[b[0]/100,b[1]/100] as XZ,half:r.cls==="6"?3.7:3.25};
})));
const cross=(a:XZ,b:XZ)=>a[0]*b[1]-a[1]*b[0];
function clearance(x:number,z:number){
 return Math.min(...segs.map(({p,q,half})=>{
  const dx=q[0]-p[0],dz=q[1]-p[1],t=Math.min(1,Math.max(0,((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-p[0]-dx*t,z-p[1]-dz*t)-half;
 }));
}
type Shown={id:string;v:readonly XYZ[]};
function sample(d:ReturnType<Survey["model"]>,match=""):Shown[]{
 const all:Shown[]=[];
 for(const m of d.meshes)for(const r of m.surfaces??[]){
  if(match&&!r.part.includes(match))continue;
  const p=m.positions,k=m.indices;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3)all.push({id:r.part,v:[k[i]!,k[i+1]!,k[i+2]!].map(n=>[p[n*3]!,p[n*3+1]!,p[n*3+2]!] as XYZ)});
 }
 return all;
}
function has([x,z]:XZ,faces:readonly Shown[]):boolean{
 return faces.some(t=>{
  const [a,b,c]=t.v as [XYZ,XYZ,XYZ];
  const p=[b[0]-a[0],b[2]-a[2]] as XZ,q=[c[0]-a[0],c[2]-a[2]] as XZ,w=[x-a[0],z-a[2]] as XZ;
  const area=cross(p,q);if(Math.abs(area)<1e-10)return false;
  const u=cross(w,q)/area,v=cross(p,w)/area;
  return Math.min(u,v,1-u-v)>=-1e-5;
 });
}
describe("observed north Kamskaya western mouth",()=>{
 it("binds the single frontage to four public views and the two immutable source road routes",()=>{
  expect([...owned]).toEqual(["x2-z2"]);expect(new Set(surveyed.witnesses).size).toBe(4);
  expect(roads.map(r=>[r.id,r.cls]).sort()).toEqual([["13565979","6"],["3495268","7"]]);
  expect(raw.streets.some(x=>x.kind==="walk"&&x.id===surveyed.walk)).toBe(true);
 });
 it("closes the documented ground hole with asphalt continuous across the mouth, without any raised curb in a lane",()=>{
  const base=sample(archiveDistrict(tiles,new Set(),false,undefined,false),".road.");
  const hole=[227.94,238.72] as const;
  expect(has(hole,base)).toBe(false);let last=Infinity;
  for(const lod of ["near","mid","far"] as const){
   const full=new Survey(lod),focus=new Survey(lod),other=new Survey(lod);draw(full);
   expect(draw(other,"x2-z1")).toBe(0);expect(other.model().meshes).toEqual([]);
   expect(draw(focus,"x2-z2")).toBeGreaterThan(30);
   const v=sample(full.model()),a=v.filter(f=>f.id.endsWith("publicAsphalt")||f.id.endsWith("wearBand"));
   expect(sample(focus.model())).toEqual(v);
   expect(v.length).toBeLessThanOrEqual(last);last=v.length;
   expect(has(hole,a)).toBe(true);
   for(const pos of [[220.26,238.12],[223.86,238.29],[226.44,238.62],[229.87,236.27],[231.41,232.16]] as const)expect(has(pos,[...base,...a])).toBe(true);
   for(const k of v)for(const [x,y,z] of k.v){
    expect(x).toBeGreaterThan(215);expect(x).toBeLessThan(233);
    expect(z).toBeGreaterThanOrEqual(222.89999);expect(z).toBeLessThan(240.15);
    if(k.id.includes("kerb")||k.id.endsWith(".walk"))expect(clearance(x,z)).toBeGreaterThan(.007);
    else expect(y).toBeLessThan(.032);
    expect(k.id).not.toMatch(/rail|axis|mark/i);
   }
  }
 });
 it("joins the old west curb exactly at the four material levels; stays separate from the tower lip and turn frontage",()=>{
  const old=new Survey("near"),front=new Survey("near"),mouth=new Survey("near");
  drawNortheastKamskayaVerges(old,"x2-z2");drawNortheastKamskayaFrontage(front);drawNortheastPublicEdges(front);
  draw(mouth,"x2-z2");
  const join=(p:readonly XYZ[])=>p.filter(q=>Math.abs(q[2]-222.9)<1e-5);
  const oldWest=sample(old.model(),"northWest").flatMap(t=>t.v);
  const newSite=sample(mouth.model()).flatMap(t=>t.v);
  expect(join(oldWest).length).toBeGreaterThan(12);
  for(const [x,y,z] of join(oldWest))expect(join(newSite).some(q=>Math.hypot(q[0]-x,q[1]-y,q[2]-z)<1e-4)).toBe(true);
  for(const q of oldWest)expect(q[2]).toBeLessThanOrEqual(222.90001);
  expect(sample(front.model()).flatMap(t=>t.v).some(([x,,z])=>x<233&&z>222.89999)).toBe(false);
 });
 it("trims only the superseded walk strip in Detail, never the source data or other features",()=>{
  for(const t of [tiles, [chunk as unknown as AreaTile]]){
   const host=t.find(o=>o.key===surveyed.archiveSheet)!,before=host.streets.find(o=>o.kind==="walk"&&o.id===surveyed.walk)!;
   const afterTiles=westMouthDetailTiles(t),after=afterTiles.find(o=>o.key===surveyed.archiveSheet)!.streets.find(o=>o.kind==="walk"&&o.id===surveyed.walk)!;
   expect(after.id).toBe(before.id);expect(before.lines?.flat().at(-1)).toEqual([21878,24036]);
   expect(after.lines?.flat().at(-1)?.[1]).toBe(22290);
   host.streets.forEach((f,i)=>{if(f!==before)expect(afterTiles.find(o=>o.key===host.key)!.streets[i]).toBe(f);});
   expect(after.lines!.length).toBe(before.lines!.length);
   if(before.lines!.length>1)expect(after.lines![0]).toBe(before.lines![0]);
  }
 });
});
