import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import {drawKrasavinskayaMarketCourt,krasavinskayaMarketCourtBounds,krasavinskayaMarketCourtEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-market-court";
import b from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-market-court/generated.json";
import src from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-market-court/source.json";

const prefix="kondratovo.krasavinskaya.marketCourt.";
const parts=Object.entries(krasavinskayaMarketCourtBounds);

describe("Krasavinskaya market-side courtyard",()=>{
 it("extracts only missing source lawns rather than duplicating five existing sidewalks",()=>{
  expect(src.walks.map(w=>[w.source.index,w.source.id])).toEqual([[407,"14616861"],[398,"10509143"],[399,"2137828"],[400,"2137844"]]);
  expect(src.refs[0]?.station).toBe("1408503324_648880550_23_1788406889");
  expect(krasavinskayaMarketCourtEvidence.retainedWalks).toEqual(["10464437","14616861","10509143","2137828","2137844"]);
  expect(Object.values(b.surfaceGapsM)).toEqual(Array(8).fill(0));
  expect(Object.values(b.uncoveredAxisM)).toEqual(Array(5).fill(0));
  expect(Object.values(b.lawnM2).reduce((a,c)=>a+c,0)).toBeCloseTo(160.54328,4);
  expect(Object.keys(b.lawnM2)).toEqual(["lawn-1701915","lawn-1701918","lawn-1701919"]);
  expect(b.noNewAccess).toBe(true);
 });

 it.each(["near","mid","far"] as const)("streams %s within the actual ground bounds, with no floating or duplicated furnishing",lod=>{
  const s=new Survey(lod),spy=vi.spyOn(s,"tri");
  expect(drawKrasavinskayaMarketCourt(s,"x8-z10")).toBe(0);
  for(const [cell,[a,d,A,D]] of parts){
   const bound=(shkolnayaObservedGroundBounds as Readonly<Record<string,readonly number[]>>)[cell]!;
   expect(bound[0]).toBeLessThanOrEqual(a);expect(bound[1]).toBeLessThanOrEqual(d);
   expect(bound[2]).toBeGreaterThanOrEqual(A);expect(bound[3]).toBeGreaterThanOrEqual(D);
   drawShkolnayaObservedGround(s,cell);
  }
  const lines=spy.mock.calls.filter(row=>row[0].startsWith(prefix));
  const fixtureLines=lines.filter(row=>row[0].startsWith(prefix+"fixture."));
  expect(lines.length).toBeGreaterThan(12);
  if(lod==="far")expect(fixtureLines).toHaveLength(0);
  else{
   expect(fixtureLines.length).toBeGreaterThan(138);
   expect([...new Set(fixtureLines.map(row=>row[1]))].sort()).toEqual(["courtyardBicycleRack","courtyardLight","courtyardPlayHut","courtyardSandbox"]);
   for(const [k,q] of Object.entries(b.fixtures)){
     const vertices=fixtureLines.filter(row=>row[0].startsWith(prefix+"fixture."+k+".")).flatMap(row=>[row[3],row[4],row[5]]);
     expect(vertices.length).toBeGreaterThan(20);
     expect(Math.min(...vertices.map(v=>v[1]))).toBeGreaterThanOrEqual(.004);
     expect(Math.min(...vertices.map(v=>v[1]))).toBeLessThanOrEqual(.016);
     expect(Math.max(...vertices.map(v=>Math.hypot(v[0]-q.at[0]!,v[2]-q.at[1]!)))).toBeLessThanOrEqual(q.reach+.001);
     expect(q.owner).toBe("x9-z11");
   }
  }
 });
});
