import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawZelyonayaSourceContinuation, zelyonayaSourceContinuationBounds, zelyonayaSourceContinuationEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/zelyonaya-source-continuation";
import {zemlyanichnayaSourceLinkEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/zemlyanichnaya-source-link";
import {southwestMidOwnerCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/cells";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the original road continuation toward Zelyonaya", () => {
  it("uses only the continuing source ID and keeps the independent page coordinates", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9901",49,"11853544"],["15/21491/9901",116,"11853544"],
    ]);
    const [a,b]=g.paths;
    expect(a?.axis[0]).toEqual(prior.connections.zemlyanichnayaT);
    expect([a?.axis.at(-1),b?.axis[0]]).toEqual(g.connections.sameIdPageSeam);
    expect(g.connections.sameIdPageGapM).toBeCloseTo(.039666,6);
    expect(b?.axis.at(-1)).toEqual([278.421,1174.141]);
    expect(g.streetLabel).toMatchObject({row:106,id:"446442",name:"Зелёная",lengthM:107.064});
    expect(g.routeLengthM).toBeCloseTo(273.443,3);
  });

  it("streams only 120 new road triangles across five grid owners", () => {
    expect(Object.keys(zelyonayaSourceContinuationBounds)).toEqual(["x2-z10","x2-z12","x3-z10","x3-z11","x3-z12"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(120);
    expect(Math.abs(patch.reduce((n,t)=>n+area(t),0)-g.roadAreaM2)).toBeLessThan(.10);
    expect(g.siteTrimAreaM2).toBeCloseTo(6.582,3);
    expect(g.reusedAreaM2).toBeCloseTo(12.692,3);
    let count=0;
    for(const [id,b] of Object.entries(zelyonayaSourceContinuationBounds)){
      const s=new Survey("near");count+=drawZelyonayaSourceContinuation(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x3-z11");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("zelyonaya.source-continuation"))).toBe(true);
  });

  it("keeps the neighboring sector's three owners and adds only twelve whole new groups", () => {
    const groups=Object.entries(g.groups);
    const owned=new Set(Object.values(southwestMidOwnerCells).flat());
    expect(g.sharedOwnersExcluded).toEqual(["3115275027","3905371080","6799222524"]);
    for(const id of g.sharedOwnersExcluded) {
      expect(owned.has(id)).toBe(true);
      expect(northwestHousing[id]).toBeUndefined();
    }
    expect(groups).toHaveLength(12);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(12);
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
