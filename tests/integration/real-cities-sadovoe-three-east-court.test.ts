import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeThreeEastCourt,sadovoeThreeEastCourtEvidence as evidence,sadovoeThreeEastCourtGeometry as geometry,sadovoeThreeEastCourtTiles} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-three-east-court";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

describe("Sadovoe No.3 east courtyard",()=>{
 it("ties four unchanged paths to four distinct mapped entrance points",()=>{
  expect(evidence.porchApproaches.map(p=>p.entrance)).toEqual(["2245070","2245071","2245072","2245073"]);
  expect(new Set(evidence.porchApproaches.map(p=>p.edge)).size).toBe(4);
  expect(Object.values(geometry.stats).reduce((a,p)=>a+p.areaM2,0)).toBeCloseTo(90.013,2);
  for(const p of Object.values(geometry.stats)){
   expect(p.landingGapM).toBe(0);
   expect(p.roadGapM).toBe(0);
  }
  expect(geometry.road.originalRoadGapM).toBe(0);
  expect(geometry.road.axisLengthM).toBeGreaterThan(30);
  expect(geometry.grass.areaM2).toBeCloseTo(73.615,2);
  expect(geometry.grass.tris.length).toBeGreaterThan(2);
  expect(geometry.curbLengthM).toBeGreaterThan(27);
 });
 it("locally substitutes only the four archive walk surfaces",()=>{
  const keys=[...evidence.porchApproaches.map(p=>p.path),"14816743","18978525"];
  const tile={key:"15/21491/9903",streets:keys.map(id=>({id,kind:id.length===8&&["14816743","18978525"].includes(id)?"road":"walk",cls:"8",lines:[],ref:0})),buildings:[],sources:[]} as unknown as AreaTile;
  const t=sadovoeThreeEastCourtTiles([tile])[0];
  expect(t?.streets.map(f=>f.id)).toEqual(["14816743","18978525"]);
  expect(tile.streets).toHaveLength(6);
  expect(sadovoeThreeEastCourtTiles([{...tile,key:"15/21491/9902"}])[0]?.streets).toHaveLength(6);
 });
 it("draws the complete surface once and keeps Far lighter",()=>{
  const a=new Survey("near"),b=new Survey("far"),d=new Survey("near");
  expect(drawSadovoeThreeEastCourt(d,"x5-z-5").aprons).toBe(0);
  const c=drawSadovoeThreeEastCourt(a),f=drawSadovoeThreeEastCourt(b);
  expect(c).toMatchObject({aprons:4,portals:3,shrubs:7,benches:1});
  expect(f).toMatchObject({aprons:4,portals:3,shrubs:7,benches:0});
  expect(c.roadTriangles).toBeGreaterThan(2);
  const trs=(m:Survey)=>m.model().meshes.reduce((n,x)=>n+x.indices.length/3,0);
  expect(trs(a)).toBeGreaterThan(trs(b));expect(trs(d)).toBe(0);
 });
});
