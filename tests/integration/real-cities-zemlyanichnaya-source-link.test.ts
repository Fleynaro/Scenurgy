import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawZemlyanichnayaSourceLink, zemlyanichnayaSourceLinkBounds, zemlyanichnayaSourceLinkEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/zemlyanichnaya-source-link";
import {sirenevayaNarodnayaLinkEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/sirenevaya-narodnaya-link";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the archived Zemlyanichnaya link", () => {
  it("joins two original lines without correcting the observed receiving-axis offset", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9901",49,"11853544"],["15/21490/9901",36,"3642939"],
    ]);
    const [main,branch]=g.paths;
    expect(main?.axis[0]).toEqual(prior.connections.sirenevayaT);
    expect(main?.axis.at(-1)).toEqual(g.connections.zemlyanichnayaT);
    expect(branch?.axis[0]).toEqual(g.connections.zemlyanichnayaT);
    expect(branch?.axis.at(-1)).toEqual([149.196,1070.012]);
    expect(g.connections.receivingAxis).toEqual([149.142,1070.079]);
    expect(g.connections.northernTOffsetM).toBeCloseTo(.0861,4);
    expect(g.streetLabel).toEqual({row:34,id:"446447",name:"Земляничная"});
    expect(g.routeLengthM).toBeCloseTo(206.645,3);
  });

  it("keeps all 112 new pavement triangles inside their four distinct owners", () => {
    expect(Object.keys(zemlyanichnayaSourceLinkBounds)).toEqual(["x1-z9","x1-z10","x1-z11","x2-z10"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(112);
    expect(Math.abs(patch.reduce((n,t)=>n+area(t),0)-g.roadAreaM2)).toBeLessThan(.10);
    expect(g.siteTrimAreaM2).toBeCloseTo(13.4,3);
    expect(g.reusedAreaM2).toBeCloseTo(12.158,3);
    let count=0;
    for(const [id,b] of Object.entries(zemlyanichnayaSourceLinkBounds)){
      const s=new Survey("near");count+=drawZemlyanichnayaSourceLink(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z9");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("zemlyanichnaya.source-link"))).toBe(true);
  });

  it("keeps 16 new owner IDs with all 17 native parts, and no inferred façades", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(16);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(17);
    expect(groups.every(([id])=>!Object.hasOwn(prior.groups,id))).toBe(true);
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
