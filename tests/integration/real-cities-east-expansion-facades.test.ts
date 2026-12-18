import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastMidDistrict} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/district-layer";
import {eastFacadeEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/facade-evidence";
import {owner as nearOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4556209861";
import {owner as tripleEntry} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622394713";
import {drawNortheastExpansion} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-expansion";

const facade=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>/\.base\.(baseWall|schematicWindow|basePlinth|paintedPanel|schematicEntrance)\./.test(r.part)&&(/^(archiveEastMid\.|kondratovo\.(archive\.northwest|mulyanka\.))/.test(r.part)||/^kondratovo\.(1562720968|1562720972|4556209091|5650946687|6013127916)\./.test(r.part))));
const roof=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).flatMap(r=>r.part.endsWith(".roof")&&r.part.includes("archiveEastMid")?Array.from(m.positions.slice(3*r.firstIndex,3*(r.firstIndex+r.indexCount))):[])).sort((a,b)=>a-b);
describe("First-pass original shells across east Kondratovo",()=>{
 it("tracks six distinct observation sets and places all ten mapped entrance anchors",()=>{
  expect(Object.keys(eastFacadeEvidence)).toHaveLength(6);
  expect(Object.values(eastFacadeEvidence).reduce((n,r)=>n+r.entrances.length,0)).toBe(10);
  const a=new Survey("near"),b=new Survey("near");
  nearOne.place(a);tripleEntry.place(b);
  expect(facade(a).filter(r=>r.part.includes(".schematicEntrance.")).length).toBe(3);
  expect(facade(b).filter(r=>r.part.includes(".schematicEntrance.")).length).toBe(3);
 });
 it.each(["near","mid","far"] as const)("keeps exactly the same cadastral caps and fourteen owners (%s)",lod=>{
  const a=new Survey(lod),b=new Survey(lod);
  expect(drawEastMidDistrict(a)).toBe(14);expect(drawEastMidDistrict(b,undefined,false)).toBe(14);
  expect(roof(a)).toEqual(roof(b));
  expect(facade(a).filter(r=>r.part.includes(".schematicWindow.")).length).toBeGreaterThan(50);
  expect(facade(b)).toHaveLength(0);
  expect(drawEastMidDistrict(new Survey(lod),"x19-z23")).toBe(0);
 });
 it("does not equip the lightweight overview or opt-in reviewed-only scope",()=>{
  const plan=new Survey("far"),reviewed=new Survey("mid"),ne=new Survey("mid"),nw=new Survey("mid");
  drawNortheastExpansion(plan,undefined,true,true);
  drawNortheastExpansion(reviewed,"x12-z11",false,false);
  drawNortheastExpansion(ne,"x12-z11");drawNortheastExpansion(nw,"x8-z12");
  expect(facade(plan)).toHaveLength(0);expect(facade(reviewed)).toHaveLength(0);
  expect(facade(ne).some(r=>r.part.includes("4622394713"))).toBe(true);
  expect(facade(nw).some(r=>r.part.includes("archive.northwest"))).toBe(true);
 });
});
