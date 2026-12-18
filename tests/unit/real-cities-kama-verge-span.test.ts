import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamaVergeSpan,kamaVergeSpanCard,kamaVergeSpanEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-verge-utility-span";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import full from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-2.json";
const tiles = [full] as unknown as readonly AreaTile[];
const cellTile = streamed.tiles as unknown as readonly AreaTile[];

describe("Visible metal span on Kama's shop-side verge",()=>{
 it("binds exactly once to the source turf in the full model and in its one gameplay cell",()=>{
  const full=new Survey("mid"),cell=new Survey("mid"),other=new Survey("mid");
  expect(drawKamaVergeSpan(full,tiles)).toEqual({kamaPublicVergeSpans:1,kamaPublicVergeSpanM:3.78});
  expect(drawKamaVergeSpan(cell,cellTile,ev.cell)).toEqual(drawKamaVergeSpan(new Survey("mid"),tiles));
  expect(drawKamaVergeSpan(other,cellTile,"x3-z-1").kamaPublicVergeSpans).toBe(0);
  expect(other.model().meshes).toHaveLength(0);
  expect(full.model()).toEqual(cell.model());
 });
 it("rejects a missing source lawn or shifted original sidewalk, rather than moving the object",()=>{
  const noTurf=tiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!==ev.green)}));
  const widenedOverObject=tiles.map(t=>({...t,streets:t.streets.map(f=>f.id===ev.walk?{...f,lines:[[[32000,-15622],[32900,-15622]]] as const}:f)}));
  for(const input of [noTurf,widenedOverObject]){
   const survey=new Survey("near");expect(drawKamaVergeSpan(survey,input).kamaPublicVergeSpans).toBe(0);expect(survey.model().meshes).toHaveLength(0);
  }
 });
 it("spends fewer triangles at distance, with two grounded feet, high point and set-off preserved",()=>{
  const indices:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);drawKamaVergeSpan(s,tiles);const model=s.model(),mesh=model.meshes[0]!;
   expect(model.meshes).toHaveLength(1);
   const y=Array.from(mesh.positions).filter((_,i)=>i%3===1);
   const floor=[...new Set(mesh.positions.filter((_,i)=>i%3===0))].filter(Number.isFinite);
   expect(Math.min(...y)).toBeCloseTo(-.025,4);expect(Math.max(...y)).toBeCloseTo(ev.axisHeight+ev.radius+(lod==="far"?0:.011),4);
   expect(Math.min(...floor)).toBeLessThan(ev.lowFoot[0]);expect(Math.max(...floor)).toBeGreaterThan(ev.highFoot[0]);
   expect(mesh.normals?.length).toBe(mesh.positions.length);expect(mesh.normals?.every(Number.isFinite)).toBe(true);
   indices.push(mesh.indices.length);
  }
  expect(indices[0]).toBeGreaterThan(indices[1]!);expect(indices[1]).toBeGreaterThan(indices[2]!);
 });
 it("opens as an independent centered rigid asset without consulting archive photos",async()=>{
  const m=await kamaVergeSpanCard.build({lod:"near"});const p=Array.from(m.meshes[0]!.positions);
  expect(p.filter((_,i)=>i%3===2).every(x=>Math.abs(x)<.26)).toBe(true);
  expect(m.meshes).toHaveLength(1);
 });
});
