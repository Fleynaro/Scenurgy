import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawEastRingCrossing,eastRingCrossingCells,eastRingCrossingId,eastRingCrossingEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/east-ring-crossing";
const e=eastRingCrossingEvidence;
const locals=areaTiles.filter(t=>t.key===e.tile);
const strings=(d:Survey)=>d.model().meshes.flatMap(m=>(m.surfaces??[]).map(k=>String(k.part)));
describe("Kondratovo east 9072552 walk connection",()=>{
 it("takes both photosensed approach types from the real fixed crossing and draws each patch once",()=>{
  expect(eastRingCrossingId).toBe("9072552");
  expect([...eastRingCrossingCells].sort()).toEqual(["x4-z-4","x4-z-5"]);
  const all=new Survey("mid"),north=new Survey("mid"),south=new Survey("mid");
  const f=drawEastRingCrossing(all,locals),n=drawEastRingCrossing(north,locals,"x4-z-4"),s=drawEastRingCrossing(south,locals,"x4-z-5");
  expect(f.eastRingWhiteBands).toBe(7);
  expect(f.eastRingYellowTraces).toBe(6);
  expect(n.eastRingPavedMarginM2).toBe(0);
  expect(n.eastRingWhiteBands).toBe(0);
  expect(s.eastRingPavedMarginM2).toBeGreaterThan(2);
  expect(s.eastRingPavedLandingM2).toBeGreaterThan(.1);
  expect(n.eastRingCurbM+s.eastRingCurbM).toBeCloseTo(f.eastRingCurbM,6);
  expect(new Set([...strings(north),...strings(south)])).toEqual(new Set(strings(all)));
 });
 it("matches the genuine clipped stream payloads with no crossing axis visible in either detail cell",()=>{
  for(const key of eastRingCrossingCells){
   const {tiles}=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+key+".json","utf8")) as {tiles:AreaTile[]};
   const full=new Survey("mid"),clipped=new Survey("mid");
   expect(drawEastRingCrossing(clipped,tiles,key)).toEqual(drawEastRingCrossing(full,locals,key));
   expect(clipped.model().meshes).toEqual(full.model().meshes);
   const archive=archiveDistrict(tiles,new Set(),false,undefined,false,true,new Set([e.crossing]));
   const parts=archive.meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
   expect(parts.some(p=>p.includes(".f9072552.crossing."))).toBe(false);
  }
 });
 it("keeps all foreign or missing-reference footprint cases idle",()=>{
  const shouldBeEmpty=[
    {tiles:locals,cell:"x3-z-4"},
    {tiles:locals.map(t=>({...t,streets:t.streets.filter(a=>a.id!==e.road)})),cell:e.south.owner},
    {tiles:locals.map(t=>({...t,streets:t.streets.filter(a=>a.id!==e.south.walk)})),cell:e.south.owner},
  ];
  for(const x of shouldBeEmpty){
    const d=new Survey("near");drawEastRingCrossing(d,x.tiles,x.cell);expect(d.model().meshes).toHaveLength(0);
  }
 });
 it.each(["near","mid","far"] as const)("keeps actual finite terrain contacts and a clear mouth at %s",lod=>{
  const d=new Survey(lod);drawEastRingCrossing(d,locals);
  const meshes=d.model().meshes;
  const xs:number[]=[];
  let floor=0,paint=0;
  for(const m of meshes)for(const r of m.surfaces??[]){
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
      const j=m.indices[i]!*3, p=[m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!];
      expect(p.every(Number.isFinite)).toBe(true);
      expect(p[0]).toBeGreaterThan(417.8);
      expect(p[0]).toBeLessThan(437.6);
      if(String(r.part).endsWith(".patch.landing")){
        xs.push(p[0]!);floor++;expect(p[1]).toBeGreaterThanOrEqual(.02499);expect(p[1]).toBeLessThanOrEqual(.05201);
      }
      if(String(r.part).includes(".zebra.")){expect(p[1]).toBeCloseTo(.045,5);paint++;}
    }
  }
  expect(paint).toBeGreaterThanOrEqual(7*6);
  expect(floor).toBeGreaterThan(1);
  expect(Math.max(...xs)-Math.min(...xs)).toBeGreaterThan(1.45);
 });
});
