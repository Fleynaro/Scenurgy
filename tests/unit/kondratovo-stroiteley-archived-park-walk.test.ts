import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestPublicBranchesEvidence as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches/index";
import {archivedStroiteleyParkWalkEvidence as e,drawArchivedStroiteleyParkWalk as draw} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-archived-park-walk";
describe("Archived Stroiteley park connector",()=>{
 it("continues the real sidewalk and joins only the same-id pair of archived fragments",()=>{
  expect(e.id).toBe("858376");
  expect(e.mode).toBe("pedestrian-only");
  expect(e.source.map(s=>s.row)).toEqual([48,183]);
  expect(e.source.every(x=>x.tag==="10_park")).toBe(true);
  expect(e.archivedDryLengthM).toBeCloseTo(63.345,3);
  expect(e.nativePageGapM).toBeLessThan(.05);
  const a=e.axis[0]!,p=old.paths.find(p=>p.id===e.edgeSouth)!;
  expect(p.axes.flat().some(q=>q[0]===a[0]&&q[1]===a[1])).toBe(true);
  expect(e.edgeNorthState).toBe("stops-by-unmodeled-class8");
 });
 it("splits exactly at the two runtime owner cells with no new lane",()=>{
  expect(Object.keys(e.cells)).toEqual(["x9-z14","x9-z15"]);
  const d=new Survey("near"),a=draw(d,"x9-z14"),b=draw(new Survey("mid"),"x9-z15");
  expect(a).toBeGreaterThan(0);expect(b).toBeGreaterThan(0);
  expect(draw(new Survey("far"))).toBe(a+b);
  expect(draw(new Survey("near"),"x8-z14")).toBe(0);
  expect(d.model().meshes.every(m=>m.surfaces?.every(s=>s.part.includes("archived-park-walk")))).toBe(true);
 });
});
