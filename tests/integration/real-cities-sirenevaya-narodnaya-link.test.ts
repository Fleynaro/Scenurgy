import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawSirenevayaNarodnayaLink, sirenevayaNarodnayaLinkBounds, sirenevayaNarodnayaLinkEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/sirenevaya-narodnaya-link";
import {vodoprovodnayaSouthwestLoopEvidence as prior} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-southwest-loop";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the ground-level loop between Sirenevaya and Narodnaya", () => {
  it("uses only the three mapped runs and stops before the grade-separated bridge arm", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9901",49,"11853544"],["15/21490/9901",57,"10992653"],["15/21490/9901",42,"20324953"],
    ]);
    const [main,connector,returnRoad]=g.paths;
    expect(main?.axis[0]).toEqual(prior.connections.westernTurn);
    expect(main?.axis.at(-1)).toEqual(g.connections.sirenevayaT);
    expect(connector?.axis[0]).toEqual(g.connections.sirenevayaT);
    expect(connector?.axis.at(-1)).toEqual(g.connections.narodnayaT);
    expect(returnRoad?.axis[0]).toEqual([66.972,895.079]);
    expect(returnRoad?.axis.at(-1)).toEqual(prior.connections.southPriorT);
    expect(returnRoad?.axis).not.toContainEqual([65.068,893.492]);
    expect(g.streetLabels).toEqual({sirenevaya:{row:17,id:"446450",name:"Сиреневая"},narodnaya:{row:19,id:"446451",name:"Народная"}});
    expect(g.routeLengthM).toBeCloseTo(492.061,3);
  });

  it("draws the new exact ground areas inside seven independent stream cells", () => {
    expect(Object.keys(sirenevayaNarodnayaLinkBounds)).toEqual(["x-2-z12","x-1-z11","x-1-z12","x0-z9","x0-z10","x0-z11","x1-z9"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(380);
    // Mesh coordinates round to millimetres after the exact polygon operation.
    expect(Math.abs(patch.reduce((n,t)=>n+area(t),0)-g.roadAreaM2)).toBeLessThan(.10);
    expect(g.siteTrimAreaM2).toBeCloseTo(56.507,3);
    expect(g.reusedAreaM2).toBeCloseTo(28.521,3);
    let count=0;
    for(const [id,b] of Object.entries(sirenevayaNarodnayaLinkBounds)){
      const s=new Survey("near");count+=drawSirenevayaNarodnayaLink(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z9");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("sirenevaya.narodnaya-link"))).toBe(true);
  });

  it("preserves the 39 new owner positions and all 41 native parts, including varied heights", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(39);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(41);
    expect([...new Set(groups.flatMap(([,o])=>o.source.map(p=>p[3])))].sort()).toEqual([2,3,5,6,8,9]);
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
