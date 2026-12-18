import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawPolevayaWestLoop, polevayaWestLoopBounds, polevayaWestLoopEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-west-survey-loop";
import {polevayaEastLinkEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-detstva-vodoprovodnaya";
import {detstvaBerezLinkEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/detstva-berezovaya-link";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the archived western loop from Polevaya", () => {
  it("uses the original neighboring street at its measured three T junctions", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9900",29,"16164316"],["15/21490/9900",27,"20324948"],
      ["15/21490/9901",39,"20324948"],["15/21491/9901",114,"20324948"],
      ["15/21491/9901",116,"11853544"],
    ]);
    const [a,b,c,d,e]=g.paths;
    expect(a?.axis[0]).toEqual(detstvaBerezLinkEvidence.connections.futurePolevaya);
    expect(a?.axis.at(-1)).toEqual(g.connections.westT);
    expect(b?.axis[0]).toEqual(g.connections.westT);
    expect(d?.axis.at(-1)).toEqual(g.connections.vodoprovodnayaWestT);
    expect(e?.axis[0]).toEqual(g.connections.vodoprovodnayaWestT);
    expect(e?.axis.at(-1)).toEqual(polevayaEastLinkEvidence.connections.tee);
    expect(g.connections.tileSeams).toEqual([[b?.axis.at(-1),c?.axis[0]],[c?.axis.at(-1),d?.axis[0]]]);
    expect(g.routeLengthM).toBeCloseTo(398.254,3);
  });

  it("emits the new provisional surface once while respecting existing building envelopes", () => {
    expect(Object.keys(polevayaWestLoopBounds)).toEqual(["x0-z14","x1-z13","x1-z14","x2-z12","x2-z13","x3-z12"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(271);
    expect(patch.reduce((n,t)=>n+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
    expect(g.siteTrimAreaM2).toBeCloseTo(25.634,3);
    expect(g.reusedAreaM2).toBeCloseTo(8.186,3);
    let count=0;
    for(const [id,b] of Object.entries(polevayaWestLoopBounds)){
      const s=new Survey("near");count+=drawPolevayaWestLoop(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z13");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("polevaya.west-loop"))).toBe(true);
  });

  it("draws 40 original groups once with every source feature part and only documented geometry", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(40);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(43);
    expect(groups.every(([id])=>!Object.hasOwn(polevayaEastLinkEvidence.groups,id))).toBe(true);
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
