import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {kamaWestWalkEvidence as ev,drawKamaWestWalkEdge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-west-walk-edge";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-2.json";
const tiles=[tile] as unknown as readonly AreaTile[];
const cellTiles=streamed.tiles as unknown as readonly AreaTile[];
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("The west Kama public zebra and shop-side rail",()=>{
 it("binds the western axis, turf edge and confirmed sign to one cell with byte-identical full-mode geometry",()=>{
  const a=new Survey("mid"),b=new Survey("mid"),c=new Survey("mid"),e=drawKamaWestWalkEdge(a,tiles);
  expect(e.kamaWestZebraBands).toBe(7);expect(e.kamaWestFacedPosts).toBe(1);
  expect(e.kamaWestRailM).toBeGreaterThan(18);expect(e.kamaWestCurbM).toBeGreaterThan(15);
  expect(drawKamaWestWalkEdge(b,cellTiles,ev.cell)).toEqual(e);
  expect(drawKamaWestWalkEdge(c,cellTiles,"x3-z-1").kamaWestZebraBands).toBe(0);
  expect(a.model()).toEqual(b.model());expect(c.model().meshes).toHaveLength(0);
 });
 it("replaces only the painted representation; does not change original road triangles or other crossing ranges",()=>{
  const old=archiveDistrict(tiles,new Set(),false),next=archiveDistrict(tiles,new Set(),false,undefined,true,false,new Set([ev.axis]));
  expect(old.meshes.filter(m=>m.part.endsWith("/roads"))).toEqual(next.meshes.filter(m=>m.part.endsWith("/roads")));
  const tags=next.meshes.filter(m=>m.part.endsWith("/crossings")).flatMap(m=>(m.surfaces??[]).map(s=>s.part));
  expect(tags.some(x=>x.includes(ev.axis))).toBe(false);expect(tags.some(x=>x.includes("9103586"))).toBe(true);
 });
 it.each(["near","mid","far"] as const)("retains seven separate paint stripes and only one pole in %s",lod=>{
  const s=new Survey(lod);drawKamaWestWalkEdge(s,tiles);const ids=parts(s);
  expect(new Set(ids.filter(id=>id.startsWith("kama.westZebra736294.stripe."))).size).toBe(7);
  expect(ids.filter(id=>id.endsWith(".publicSouthPost"))).toHaveLength(1);
  expect(ids.some(id=>id.includes("green2515228"))).toBe(false);
  const fields=s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes(".seenSouthFace.")&&r.part.endsWith(".field")).map(r=>({name:r.part,e:m.normals?.[m.indices[r.firstIndex]!*3]})));
  expect(fields).toHaveLength(2);
  for(const field of fields)expect(field.e!*(field.name.includes("Face.0")?1:-1)).toBeGreaterThan(.9);
  for(const m of s.model().meshes)expect(m.positions.every(Number.isFinite)).toBe(true);
  const curbY=s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes("shopSideCurb.")).flatMap(r=>Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount),i=>m.positions[i*3+1]!)));
  expect(Math.min(...curbY)).toBeLessThan(-.06);
  expect(Math.max(...curbY)).toBeCloseTo(.115,3);
 });
 it("will not duplicate a different axis, or assume a relocated road supports the old stripes",()=>{
  const a=new Survey("mid"),b=new Survey("mid");
  const noAxis=tiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!==ev.axis)}));
  const otherRoad=tiles.map(t=>({...t,streets:t.streets.map(f=>f.id===ev.road?{...f,lines:[[[30900,-14100],[33000,-14100]]] as const}:f)}));
  expect(drawKamaWestWalkEdge(a,noAxis).kamaWestZebraBands).toBe(0);expect(a.model().meshes).toHaveLength(0);
  expect(drawKamaWestWalkEdge(b,otherRoad).kamaWestZebraBands).toBe(0);
  expect(parts(b).every(id=>!id.startsWith("kama.westZebra736294"))).toBe(true);
 });
});
