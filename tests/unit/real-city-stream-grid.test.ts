import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe,expect,it } from "vitest";
import { archiveDistrict } from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import { areaTiles } from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type { AreaFeature,AreaTile,ArchiveBuilding } from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const root=resolve("asset-packs/real-cities/perm/kondratovo/stream-data");
const read=<T>(name:string):T=>JSON.parse(readFileSync(resolve(root,name),"utf8"));
const manifest=read<readonly {id:string;box:readonly [number,number,number,number];owners:readonly string[]}[]>("manifest.json");
const receipts=read<{sourceBuildings:number;sourceSurfaces:number;completeDetailPayloadBytes:number;largestCellBytes:number;overviewBytes:number;splitLineQuantizationDriftM:number;splitPolygonQuantizationDriftM2:number;exactBoundaryTurns:number;sceneBox:readonly [number,number,number,number]}>("receipt.json");
const cells=manifest.map(m=>({...m,...read<{tiles:readonly AreaTile[];homes:readonly string[]}>("cells/"+m.id+".json")}));
const key=(tile:AreaTile,f:AreaFeature)=>[tile.key,f.id,f.kind,f.ref].join("|");
const pts=(b:ArchiveBuilding)=>b.parts.flatMap(p=>p.polys.flatMap(p=>p.rings.flat()));
const counts=(tiles:readonly AreaTile[])=>archiveDistrict(tiles,new Set(),false).meshes.reduce((n,m)=>n+m.indices.length/3,0);

describe("Kondratovo realtime gameplay cells",()=>{
 it("preserves immutable source footprints under one 96m owner, including cross-boundary buildings",()=>{
  const source=new Map(areaTiles.flatMap(t=>t.buildings).map(g=>[g.id,g]));
  let straddling=0;const got=new Set<string>();
  for(const {id,box,owners,tiles,homes} of cells){
   expect(homes).toEqual(owners);
   const groups=tiles.flatMap(t=>t.buildings);
   expect(groups.map(g=>g.id).sort()).toEqual(homes);
   for(const g of groups){
    expect(got.has(g.id)).toBe(false);got.add(g.id);
    expect(g).toEqual(source.get(g.id));
    const points=pts(g);
    const a=Math.min(...points.map(([e])=>e)),b=Math.min(...points.map(([,n])=>n)),c=Math.max(...points.map(([e])=>e)),d=Math.max(...points.map(([,n])=>n));
    const x=Math.floor((a+c)/19200),z=Math.floor((b+d)/19200);
    expect(id).toBe("x"+x+"-z"+z);
    expect(box[0]).toBeLessThanOrEqual(a/100);expect(box[1]).toBeLessThanOrEqual(b/100);
    expect(box[2]).toBeGreaterThanOrEqual(c/100);expect(box[3]).toBeGreaterThanOrEqual(d/100);
    expect(receipts.sceneBox[0]).toBeLessThanOrEqual(a/100);expect(receipts.sceneBox[1]).toBeLessThanOrEqual(b/100);
    expect(receipts.sceneBox[2]).toBeGreaterThanOrEqual(c/100);expect(receipts.sceneBox[3]).toBeGreaterThanOrEqual(d/100);
    if(a<x*9600||b<z*9600||c>(x+1)*9600||d>(z+1)*9600)straddling++;
   }
  }
  expect(got.size).toBe(source.size);expect(got.size).toBe(receipts.sourceBuildings);expect(straddling).toBeGreaterThan(12);
 });
 it("closes matching surface endpoints and emits the exact-boundary bevels once",()=>{
  const before=new Set(areaTiles.flatMap(t=>t.streets.map(f=>key(t,f))));
  const after=new Set<string>(),tips=new Map<string,Set<string>>();
  let joins=0,trianglesForJoins=0;
  for(const c of cells)for(const t of c.tiles)for(const f of t.streets){
   const k=key(t,f);after.add(k);
   for(const line of f.lines??[])for(const q of [line[0],line.at(-1)]){
    if(q&&(q[0]%9600===0||q[1]%9600===0)){
     const id=k+"|"+q.join(","),set=tips.get(id)??new Set<string>();set.add(c.id);tips.set(id,set);
    }
   }
   for(const [a,q,b] of f.joins??[]){
    expect(q[0]%9600===0||q[1]%9600===0).toBe(true);
    expect(c.id).toBe("x"+Math.floor(q[0]/9600)+"-z"+Math.floor(q[1]/9600));
    expect(a).not.toEqual(b);joins++;
   }
   if(f.joins){
    const {joins:_ignore,...noJoins}=f;
    const first={...t,buildings:[],streets:[f]},second={...first,streets:[noJoins]};
    trianglesForJoins+=counts([first])-counts([second]);
   }
  }
  expect(after).toEqual(before);expect(after.size).toBe(receipts.sourceSurfaces);
  expect([...tips.values()].filter(x=>x.size>1).length).toBeGreaterThan(40);
  expect(joins).toBe(receipts.exactBoundaryTurns);expect(trianglesForJoins).toBe(joins);
  expect(receipts.splitLineQuantizationDriftM).toBeLessThan(.04);
  expect(receipts.splitPolygonQuantizationDriftM2).toBeLessThan(6);
 });
 it("keeps the distant overview cheap and derived from actual owners, not fictitious volumes",()=>{
  const far=read<readonly AreaTile[]>("overview.json");
  const source=new Map(areaTiles.flatMap(t=>t.buildings).map(g=>[g.id,g]));
  const groups=far.flatMap(t=>t.buildings);
  expect(groups.length).toBeGreaterThan(300);expect(receipts.overviewBytes).toBeLessThan(receipts.completeDetailPayloadBytes*.36);
  expect(receipts.largestCellBytes).toBeLessThan(16000);
  for(const g of groups)for(const p of g.parts)expect(source.get(g.id)?.parts.find(q=>q.id===p.id)?.h).toEqual(p.h);
  expect(counts(far)).toBeLessThan(counts(areaTiles)*.55);
 });
});
