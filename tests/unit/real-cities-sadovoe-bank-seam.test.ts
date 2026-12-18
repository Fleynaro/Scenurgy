import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {drawSadovoeBankSeam,sadovoeBankCells,sadovoeBankEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-bank-seam";
const e=sadovoeBankEvidence,area=areaTiles.filter(t=>t.key===e.tile);
const run=(lod:"near"|"mid"|"far",cell?:string,data=area)=>{
 const d=new Survey(lod),f=drawSadovoeBankSeam(d,data,cell);
 const g=d.model().meshes;
 return {f,g,parts:g.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)))};
};
describe("Sadovoe middle-bank physical and game seams",()=>{
 it("continues the same existing roadbanks only; one preceding guard post is reused, not repeated",()=>{
  const {f,parts}=run("mid");
  expect(f.sadovoeBankPanels).toBe(29);expect(f.sadovoeBankPosts).toBe(29);
  expect(f.sadovoeBankTurfM2).toBeGreaterThan(16);expect(f.sadovoeBankAsphaltM2).toBeGreaterThan(.025);
  expect(f.sadovoeBankCurbM).toBeGreaterThan(101);
  expect(parts.some(x=>x.endsWith(".guard.post.0"))).toBe(false);
  expect(parts.some(x=>x.includes("zebra")||x.includes("paint"))).toBe(false);
  expect(run("mid",undefined,area.map(t=>({...t,streets:t.streets.filter(f=>f.id!==e.road)})))).toEqual(run("mid","x2-z-1"));
 });
 it("matches the unclipped run exactly in all four real runtime payloads, with no duplicate owns",()=>{
  const whole=run("mid");
  const parts:string[]=[],sums:number[]=[];let posts=0,panels=0;
  for(const key of sadovoeBankCells){
   const {tiles}=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+key+".json","utf8")) as {tiles:AreaTile[]};
   const a=run("mid",key),b=run("mid",key,tiles);
   expect(b).toEqual(a);
   expect(a.g.length).toBeGreaterThan(0);
   parts.push(...a.parts);sums.push(a.f.sadovoeBankCurbM);posts+=a.f.sadovoeBankPosts;panels+=a.f.sadovoeBankPanels;
  }
  expect(panels).toBe(29);expect(posts).toBe(29);
  expect(sums.reduce((a,b)=>a+b,0)).toBeCloseTo(whole.f.sadovoeBankCurbM,5);
  expect([...parts].sort()).toEqual([...whole.parts].sort());
  expect(new Set(parts).size).toBe(parts.length);
  const c="x3-z-5",q=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+c+".json","utf8")) as {tiles:AreaTile[]};
  const strip=q.tiles.find(t=>t.key===e.tile)!;
  expect(strip.streets.some(x=>x.id===e.road)).toBe(false);
  expect(run("mid",c,q.tiles).f.sadovoeBankCurbM).toBeGreaterThan(11);
  const noApproach=q.tiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!=="17840231")}));
  expect(run("mid",c,noApproach).g).toHaveLength(0);
 });
 it.each([["x3-z-4","x4-z-4","east",384],["x3-z-5","x4-z-5","east",384],
  ["x3-z-4","x3-z-5","north",-384]] as const)("gives the same curb contact through %s and %s", (a,b,axis,coord)=>{
   function vertices(key:string){
    const hits:string[]=[];
    for(const m of run("mid",key).g)for(const range of m.surfaces??[]){
     if(!String(range.part).includes(".curb.")||!String(range.part).endsWith(".top"))continue;
     for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++){
      const n=m.indices[i]!*3,e=m.positions[n]!,y=m.positions[n+1]!,z=m.positions[n+2]!;
      if(Math.abs((axis==="east"?e:z)-coord)<.09)
        hits.push([e,y,z].map(v=>Math.round(v*100000)).join(","));
     }
    }
    return [...new Set(hits)].sort();
   }
   expect(vertices(a)).not.toHaveLength(0);expect(vertices(a)).toEqual(vertices(b));
 });
 it("omits only near fixtures as distant cost decreases, and never leaves floating posts",()=>{
  const sizes=(["near","mid","far"] as const).map(lod=>run(lod).g.reduce((n,m)=>n+m.indices.length/3,0));
  expect(sizes[0]).toBeGreaterThan(sizes[1]!);
  expect(sizes[1]).toBeGreaterThan(sizes[2]!);
  for(const m of run("near").g)for(const r of m.surfaces??[]){
   if(!String(r.part).includes(".guard.post."))continue;
   const ys=[];for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)ys.push(m.positions[m.indices[i]!*3+1]!);
   expect(Math.min(...ys)).toBeCloseTo(.004,5);
   expect(Math.max(...ys)).toBeCloseTo(.868,5);
  }
 });
});
