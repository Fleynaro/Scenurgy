import { describe, expect, it } from "vitest";
import { placeSeven, houseSeven } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-seven/builder";
import { Survey } from "../../asset-packs/real-cities/construction/observed-model";
const roof=(s:Survey)=>s.model().meshes.find(m=>m.material==="real-cities:zinc")!.positions;
const shell=(s:Survey)=>s.model().meshes.find(m=>m.material==="real-cities:stone")!.positions;
const XZ=(pos:Float32Array)=>[...pos].filter((_,i)=>i%3!==1);
const y=(pos:Float32Array)=>[...new Set([...pos].filter((_,i)=>i%3===1))].sort((a,b)=>a-b);

describe("Kondratovo residence №7 with a photo-matched metal roof",()=>{
 it("keeps the source geometry and one entrance under both height settings",()=>{
  const archive=new Survey("far"),photo=new Survey("far");
  const a=placeSeven(archive,"archive"),b=placeSeven(photo,"panorama");
  expect(a.sourceGroup).toBe("105887807");expect(a.sourceOutlineVertices).toBe(8);
  expect(a.doorCount).toBe(1);expect(b.doorCount).toBe(1);
  expect(XZ(shell(archive))).toEqual(XZ(shell(photo)));expect(XZ(roof(archive))).toEqual(XZ(roof(photo)));
  expect(y(roof(archive))).toEqual([10.25,12]);
  expect(y(roof(photo))[0]).toBeCloseTo(16.4,4);
  expect(y(roof(photo))[1]).toBeCloseTo(18.7,4);
 });
 it("renders a roof, four distinct balconies and roof vents on every ordered LOD budget",()=>{
  const l=["near","mid","far"] as const;
  const v=l.map(lod=>houseSeven.build({lod}));
  const tris=v.map(m=>m.meshes.reduce((s,b)=>s+b.indices.length/3,0));
  expect(tris[0]).toBeLessThan(4800);expect(tris[0]).toBeGreaterThan(tris[1]!);
  expect(tris[1]).toBeGreaterThan(tris[2]!);
  for(const m of v){expect(m.facts?.balconies).toBe(4);expect(m.facts?.doorCount).toBe(1);expect(m.facts?.roofFacets).toBeGreaterThan(7);
   expect(m.meshes.flatMap(t=>t.surfaces?.map(s=>String(s.part))??[]).filter(s=>/^kondratovo.numberSeven.vent.[0-2]$/.test(s))).toHaveLength(3);}
 });
});
