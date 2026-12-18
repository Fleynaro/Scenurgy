import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawVodoprovodnayaSouthwestLoop, vodoprovodnayaSouthwestLoopBounds, vodoprovodnayaSouthwestLoopEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-southwest-loop";
import {vodoprovodnayaSouthBranchEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-south-branch";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the southwestern Vodoprovodnaya loop", () => {
  it("closes four existing source sections with original native endpoints", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9900",31,"11853544"],["15/21490/9901",49,"11853544"],
      ["15/21490/9901",40,"6539767"],["15/21490/9901",44,"12000224"],
    ]);
    const [mainA,mainB,turn,returnRoad]=g.paths;
    expect([prior.connections.northPageCap,mainA?.axis[0]]).toEqual(g.connections.fromOldCap);
    expect([mainA?.axis.at(-1),mainB?.axis[0]]).toEqual(g.connections.midwayPageSeam);
    expect(mainB?.axis.at(-1)).toEqual(g.connections.westernTurn);
    expect(turn?.axis[0]).toEqual(g.connections.westernTurn);
    expect(turn?.axis.at(-1)).toEqual(g.connections.lowerBend);
    expect(returnRoad?.axis[0]).toEqual(g.connections.lowerBend);
    expect(returnRoad?.axis.at(-1)).toEqual(prior.connections.southPriorT);
    expect(g.routeLengthM).toBeCloseTo(416.81,3);
  });

  it("registers exactly one unconfirmed footway candidate and emits only the carriageway mesh", () => {
    expect(g.unbuiltWalkCandidate.rows).toEqual([18,21]);
    expect(g.unbuiltWalkCandidate.ids).toEqual(["245340","12881662"]);
    expect(g.unbuiltWalkCandidate.axis).toEqual([[-51.432,1253.857],[-1.614,1295.464]]);
    expect(g.unbuiltWalkCandidate.geometryEmitted).toBe(false);
    expect(g.unbuiltWalkCandidate.surface).toBe("unverified");
    expect(Object.keys(vodoprovodnayaSouthwestLoopBounds)).toEqual(["x-2-z11","x-2-z12","x-1-z10","x-1-z11","x-1-z12","x-1-z13","x0-z9","x0-z10"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(243);
    expect(patch.reduce((n,t)=>n+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
    expect(g.siteTrimAreaM2).toBeCloseTo(35.946,3);
    expect(g.reusedAreaM2).toBeCloseTo(4.076,3);
    let count=0;
    for(const [id,b] of Object.entries(vodoprovodnayaSouthwestLoopBounds)){
      const s=new Survey("near");count+=drawVodoprovodnayaSouthwestLoop(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x-2-z12");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("vodoprovodnaya.southwest-loop"))).toBe(true);
  });

  it("preserves the 24 new archival group IDs and their independent untouched envelopes", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(24);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(24);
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
