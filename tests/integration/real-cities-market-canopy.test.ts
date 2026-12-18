import {expect,it} from "vitest";
import fs from "node:fs";import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawMarketCanopy,marketCanopyEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/market-canopy";
import {greenContains} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-public-planting";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type {AreaTile,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
const data=JSON.parse(fs.readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-2.json","utf8")) as {tiles:AreaTile[]};
function get(lod:LOD,tiles=areaTiles,cell?:string){const s=new Survey(lod);const f=drawMarketCanopy(s,tiles,cell);return {mesh:s.model(),f};}
it("requires both independent public shop anchors, not the unrelated mapped lawn, and has exactly one identical full/stream owner at each LOD",()=>{
 expect(ev.stationIds.length).toBe(3);
 const counts:number[]=[];
 for(const lod of ["near","mid","far"] as const){const all=get(lod),one=get(lod,data.tiles,ev.cell);
  expect(all).toEqual(one);expect(all.f).toEqual({marketPublicCanopyBands:1});expect(get(lod,data.tiles,"x4-z-2").mesh.meshes).toHaveLength(0);
  counts.push(all.mesh.meshes.reduce((n,m)=>n+m.indices.length/3,0));
 }
 expect(counts[0]!).toBeLessThan(15500);expect(counts[1]!).toBeLessThan(counts[0]!/2);expect(counts[2]!).toBeLessThan(620);
 expect(get("near",areaTiles.map(t=>({...t,buildings:t.buildings.filter(g=>g.id!==ev.stalls[0])}))).f.marketPublicCanopyBands).toBe(0);
 expect(get("near",areaTiles.map(t=>({...t,streets:t.streets.filter(p=>p.id!=="2515228")}))).f.marketPublicCanopyBands).toBe(1);
});
function gap(px:number,pn:number,a:CM,b:CM){
 const x=a[0]*.01,y=a[1]*.01,dx=b[0]*.01-x,dy=b[1]*.01-y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((px-x)*dx+(pn-y)*dy)/l)):0;
 return Math.hypot(px-x-t*dx,pn-y-t*dy);
}
it("keeps the public path, parking, shop walls and roofs clear; has one lower and one taller section without inventing trunk positions",()=>{
 const tile=data.tiles.find(t=>t.key===ev.tile)!,exclusions=tile.buildings.filter(g=>[...ev.stalls,"1956066021"].includes(g.id)).flatMap(g=>g.parts.flatMap(p=>p.polys.map(f=>f.rings)));
 const lots=tile.streets.filter(f=>f.id==="2222096").flatMap(f=>f.polys??[]),paths=tile.streets.filter(f=>["2096333","10070966"].includes(f.id)).flatMap(f=>f.lines??[]);
 let lowPeak=-1,highPeak=-1,solidHits=0,pathHits=0,parkingHits=0;
 for(const m of get("near").mesh.meshes){expect((m.surfaces??[]).every(r=>r.part.includes("continuousFoliage")&&!r.part.includes("trunk"))).toBe(true);
  for(let i=0;i<m.positions.length;i+=3){
   const e=m.positions[i]!,h=m.positions[i+1]!,n=m.positions[i+2]!;
   expect(Number.isFinite(e+h+n)).toBe(true);if(n>-115&&n<-105)lowPeak=Math.max(lowPeak,h);if(n<=-120)highPeak=Math.max(highPeak,h);
   if(h<3.40&&exclusions.some(poly=>greenContains(poly,e,n)))solidHits++;
   if(lots.some(p=>greenContains(p.rings,e,n)))parkingHits++;
   if(paths.some(line=>line.slice(1).some((b,j)=>gap(e,n,line[j]!,b)<.88)))pathHits++;
  }
 }
 expect([solidHits,pathHits,parkingHits]).toEqual([0,0,0]);expect(lowPeak).toBeGreaterThan(5);expect(highPeak).toBeGreaterThan(lowPeak+.75);expect(highPeak).toBeLessThan(9);
});
