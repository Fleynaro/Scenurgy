import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawPolevayaLowerWestLoop, polevayaLowerWestLoopBounds, polevayaLowerWestLoopEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-lower-west-loop";
import {polevayaWestLoopEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-west-survey-loop";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the lower western Polevaya loop", () => {
  it("uses five original lines, with traceable seams and the native imperfect T", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9900",29,"16164316"],["15/21490/9900",28,"3642936"],
      ["15/21490/9901",43,"3642936"],["15/21490/9901",49,"11853544"],
      ["15/21491/9901",116,"11853544"],
    ]);
    const [a,b,c,d,e]=g.paths;
    expect(a?.axis[0]).toEqual(prior.connections.westT);
    expect(a?.axis.at(-1)).toEqual(g.connections.lowerWestT);
    expect(b?.axis[0]).toEqual(g.connections.lowerWestT);
    expect([c?.axis.at(-1),d?.axis[0]]).toEqual(g.connections.lowerVodoprovodnaya);
    expect(g.connections.lowerVodoprovodnayaGapM).toBeCloseTo(.0795,4);
    expect(e?.axis.at(-1)).toEqual(prior.connections.vodoprovodnayaWestT);
    expect(g.connections.tileSeams).toEqual([[b?.axis.at(-1),c?.axis[0]],[d?.axis.at(-1),e?.axis[0]]]);
    expect(g.routeLengthM).toBeCloseTo(394.867,3);
  });

  it("emits the new surface in exactly seven non-overlapping cell owners", () => {
    expect(Object.keys(polevayaLowerWestLoopBounds)).toEqual(["x0-z13","x0-z14","x1-z11","x1-z12","x1-z13","x2-z11","x2-z12"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(313);
    expect(patch.reduce((n,t)=>n+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
    expect(g.siteTrimAreaM2).toBeCloseTo(34.218,3);
    expect(g.reusedAreaM2).toBeCloseTo(8.073,3);
    let count=0;
    for(const [id,b] of Object.entries(polevayaLowerWestLoopBounds)){
      const s=new Survey("near");count+=drawPolevayaLowerWestLoop(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z12");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("polevaya.lower-west-loop"))).toBe(true);
  });

  it("registers 38 groups and 40 pieces once, without making up façade details", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(38);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(40);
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
