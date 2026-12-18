import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawVesenniySourceLane, vesenniySourceLaneBounds, vesenniySourceLaneEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vesenniy-source-lane";
import {southwestMidOwnerCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/cells";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the two-page Vesennij lane", () => {
  it("uses the same native ID on both pages and ends at each exact existing junction", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21491/9901",121,"12000226"],["15/21490/9901",68,"12000226"],
    ]);
    const [a,b]=g.paths;
    expect(a?.axis[0]).toEqual([286.680,1048.758]);
    expect([a?.axis.at(-1),b?.axis[0]]).toEqual(g.connections.sameIdPageSeam);
    expect(g.connections.sameIdPageGapM).toBeCloseTo(.039665,6);
    expect(b?.axis.at(-1)).toEqual([235.298,1139.434]);
    expect(g.connections.westernRawCap).toEqual([235.228,1139.55]);
    expect(g.streetLabels.map(p=>[p.id,p.name])).toEqual([["446445","Весенний пер."],["446445","Весенний пер."]]);
    expect(g.routeLengthM).toBeCloseTo(104.257,3);
  });

  it("draws the road once and only in its two detailed stream cells", () => {
    expect(Object.keys(vesenniySourceLaneBounds)).toEqual(["x2-z10","x2-z11"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(15);
    expect(Math.abs(patch.reduce((n,t)=>n+area(t),0)-g.roadAreaM2)).toBeLessThan(.10);
    expect(g.siteTrimAreaM2).toBe(0);
    expect(g.reusedAreaM2).toBeCloseTo(15.978,3);
    let count=0;
    for(const [id,b] of Object.entries(vesenniySourceLaneBounds)){
      const s=new Survey("near");count+=drawVesenniySourceLane(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x2-z11");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("vesenniy.source-lane"))).toBe(true);
  });

  it("adds only the five whole source owners not already present in either sector", () => {
    const groups=Object.entries(g.groups);
    const owned=new Set(Object.values(southwestMidOwnerCells).flat());
    expect(groups.map(([id])=>id)).toEqual(["3115272627","3115273837","3115274197","3115357097","6798534014"]);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(5);
    for(const [id,part] of groups){
      expect(owned.has(id)).toBe(false);
      expect(northwestHousing[id]?.bounds).toEqual(part.bounds);
      expect(northwestHousingCards.filter(c=>c.id.endsWith(id))).toHaveLength(1);
      const s=new Survey("near");drawNorthwestHousing(s,part.owner);
      const own=s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".b"+id+"."));
      expect(own.some(r=>r.part.endsWith(".roof"))).toBe(true);
      expect(own.every(r=>!/window|door|entrance/i.test(r.part))).toBe(true);
    }
  });
});
