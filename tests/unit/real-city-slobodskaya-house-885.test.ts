import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {slobodskaya885 as src,slobodskaya885NorthEvidence as north,drawSlobodskaya885 as draw,slobodskaya885Card as card} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts/g1580395064";
import {drawLowerSlobodskayaFront,lowerSlobodskayaFrontBounds,lowerSlobodskayaCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts";
const names=(q:Survey)=>q.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part).filter(p=>p.startsWith("kondratovo.slob885."));
const area=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
describe("Slobodskaya two-tone house 885",()=>{
 it("ties the shallow two-fall roof and archive cap to one original ring",()=>{
  expect([src.sourceTile,src.index,src.id,src.partId,src.height]).toEqual(["15/21491/9902",885,"1580395064","1580395064",6]);
  expect(src.ring).toHaveLength(7);
  for(const roof of [src.roof,src.rawRoof])expect(roof.reduce((s,t)=>s+area(t),0)).toBeCloseTo(src.areaM2,4);
  expect(src.borders[4]![0]![1]).toBeCloseTo(8.62,4);
  expect(src.borders[4]!.at(-1)![1]).toBeGreaterThan(10.9);
  expect(card.build({lod:"near",heightMode:"archive"}).facts?.crestEstimateM).toBe(6);
 });
 it("keeps all intentional facade glazing on the three photographed exterior faces",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),raw=new Survey("near");
  expect(draw(near)?.windows).toBe(15);draw(mid);draw(far);draw(raw,undefined,false);
  const supported=new RegExp("\\.face[345]\\.");
  expect(names(near).filter(n=>n.includes(".pane")).every(n=>supported.test(n))).toBe(true);
  expect(names(near).filter(n=>n.includes(".upper")).every(n=>supported.test(n))).toBe(true);
  expect(names(near).filter(n=>n.includes("ventStack"))).toHaveLength(2);
  expect(names(near).length).toBeGreaterThan(names(mid).length);
  expect(names(mid).length).toBeGreaterThan(names(far).length);
  expect(names(raw).every(n=>n.endsWith("archiveWall")||n.endsWith(".roof"))).toBe(true);
 });
 it("records the north-side evidence separately and leaves its obscured base closed",()=>{
  expect(north.edge).toBe(5);expect(north.stations).toHaveLength(2);
  const a=new Survey("near"),b=new Survey("far"),raw=new Survey("near");draw(a);draw(b);draw(raw,undefined,false);
  const wall=(s:Survey)=>names(s).filter(n=>n.includes(".face5."));
  expect(wall(a).filter(n=>n.includes(".pane"))).toHaveLength(5);
  expect(wall(a).filter(n=>n.includes("northAirHousing"))).toHaveLength(1);
  expect(wall(a).some(n=>n.toLowerCase().includes("door"))).toBe(false);
  expect(wall(b).some(n=>n.includes("northPanelJoint")||n.includes("northAirHousing"))).toBe(false);
  expect(wall(raw).every(n=>n.endsWith("archiveWall"))).toBe(true);
 });
 it("registers exactly one district owner even in reviewed-only mode, not the strict archive",()=>{
  const q=new Survey("near"),old=new Survey("near"),outside=new Survey("near");
  drawLowerSlobodskayaFront(q,"x5-z2",false,true);
  drawLowerSlobodskayaFront(old,"x5-z2",true,false);
  drawLowerSlobodskayaFront(outside,"x5-z3",true,true);
  expect(names(q).filter(n=>n.endsWith(".roof"))).toHaveLength(1);
  expect(names(outside)).toHaveLength(0);expect(names(old)).toHaveLength(0);
  expect(lowerSlobodskayaFrontBounds["x5-z2"]![3]).toBeGreaterThan(280.4102);
  expect(lowerSlobodskayaCards.filter(c=>c.id.endsWith(src.id))).toHaveLength(1);
 });
});
