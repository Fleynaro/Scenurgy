import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawVodoprovodnayaSouthBranch, vodoprovodnayaSouthBranchBounds, vodoprovodnayaSouthBranchEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-south-branch";
import {polevayaSouthwestLoopEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-southwest-loop";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the southern Vodoprovodnaya branch", () => {
  it("uses only the original source sections, with honest caps and a shared T", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9901",49,"11853544"],["15/21490/9901",44,"12000224"],
    ]);
    const [main,branch]=g.paths;
    expect(main?.axis[0]).toEqual(prior.connections.southVodoprovodnaya[1]);
    expect(main?.axis).toContainEqual(g.connections.middleT);
    expect(branch?.axis[0]).toEqual(g.connections.middleT);
    expect(main?.axis.at(-1)).toEqual(g.connections.northPageCap);
    expect(branch?.axis.at(-1)).toEqual(g.connections.southPriorT);
    expect(g.routeLengthM).toBeCloseTo(443.107,3);
  });

  it("adds the new pavement in exactly one owner for each of its 144 faces", () => {
    expect(Object.keys(vodoprovodnayaSouthBranchBounds)).toEqual(["x-1-z12","x0-z9","x0-z10","x0-z11","x0-z12","x1-z10","x1-z11"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(144);
    expect(patch.reduce((n,t)=>n+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
    expect(g.siteTrimAreaM2).toBeCloseTo(17.425,3);
    expect(g.reusedAreaM2).toBeCloseTo(3.987,3);
    let count=0;
    for(const [id,b] of Object.entries(vodoprovodnayaSouthBranchBounds)){
      const s=new Survey("near");count+=drawVodoprovodnayaSouthBranch(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z10");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("vodoprovodnaya.south-branch"))).toBe(true);
  });

  it("adds 56 whole group IDs, leaves unknown height flat, and retains split heights", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(56);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(64);
    expect(groups.every(([id])=>!Object.hasOwn(prior.groups,id))).toBe(true);
    expect(g.groups["3302430925"].source.map(p=>p[3])).toEqual([3,6,6]);
    expect(g.groups["4175604473"].walls).toHaveLength(0);
    expect(g.groups["4175604473"].plans).toHaveLength(2);
    for(const [id,part] of groups){
      expect(northwestHousing[id]?.bounds).toEqual(part.bounds);
      expect(northwestHousingCards.filter(c=>c.id.endsWith(id))).toHaveLength(1);
      const s=new Survey("near");drawNorthwestHousing(s,part.owner);
      const own=s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".b"+id+"."));
      expect(own.some(r=>r.part.endsWith(part.tops.length?".roof":".plan"))).toBe(true);
      expect(own.every(r=>!/window|door|entrance/i.test(r.part))).toBe(true);
    }
  });
});
