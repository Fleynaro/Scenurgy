import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawPolevayaSouthwestLoop, polevayaSouthwestLoopBounds, polevayaSouthwestLoopEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-southwest-loop";
import {polevayaLowerWestLoopEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-lower-west-loop";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the southwestern Polevaya source closure", () => {
  it("keeps the original source joints, page seam and centerline data", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9900",29,"16164316"],["15/21490/9901",47,"16164316"],
      ["15/21490/9901",49,"11853544"],
    ]);
    const [a,b,c]=g.paths;
    expect(a?.axis[0]).toEqual(prior.connections.lowerWestT);
    expect([a?.axis.at(-1),b?.axis[0]]).toEqual(g.connections.tileSeam);
    expect([b?.axis.at(-1),c?.axis[0]]).toEqual(g.connections.southVodoprovodnaya);
    expect(c?.axis.at(-1)).toEqual(prior.connections.lowerVodoprovodnaya[1]);
    expect(g.connections.southVodoprovodnayaGapM).toBeCloseTo(.0029,4);
    expect(g.routeLengthM).toBeCloseTo(399.042,3);
  });

  it("streams only the new unclashed road polygons in six game cells", () => {
    expect(Object.keys(polevayaSouthwestLoopBounds)).toEqual(["x-1-z13","x0-z12","x0-z13","x1-z11","x1-z12","x2-z11"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(239);
    expect(patch.reduce((n,t)=>n+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
    expect(g.siteTrimAreaM2).toBeCloseTo(27.997,3);
    expect(g.reusedAreaM2).toBeCloseTo(8.43,3);
    let count=0;
    for(const [id,b] of Object.entries(polevayaSouthwestLoopBounds)){
      const s=new Survey("near");count+=drawPolevayaSouthwestLoop(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z12");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("polevaya.southwest-loop"))).toBe(true);
  });

  it("adds 42 new owner IDs, preserving the 2m and 3m pieces of the multipart building", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(42);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(47);
    expect(groups.every(([id])=>!Object.hasOwn(prior.groups,id))).toBe(true);
    expect(g.groups["1521740009"].source.map(p=>p[3])).toEqual([2,3,3]);
    expect([...new Set(g.groups["1521740009"].tops.map(p=>p[0]))]).toEqual([2,3]);
    for(const [id,part] of groups){
      expect(northwestHousing[id]?.bounds).toEqual(part.bounds);
      expect(northwestHousingCards.filter(c=>c.id.endsWith(id))).toHaveLength(1);
      const s=new Survey("near");drawNorthwestHousing(s,part.owner);
      const own=s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".b"+id+"."));
      expect(own.some(r=>r.part.endsWith(".roof"))).toBe(true);
      expect(own.every(r=>!/window|door|entrance/i.test(r.part))).toBe(true);
    }
  });
});
