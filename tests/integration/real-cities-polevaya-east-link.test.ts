import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawPolevayaEastLink, polevayaEastLinkBounds, polevayaEastLinkEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/polevaya-detstva-vodoprovodnaya";
import {detstvaBerezLinkEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/detstva-berezovaya-link";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the archived eastern Polevaya link", () => {
  it("keeps all four ends and page transitions at their native positions", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
      ["15/21490/9900",29,"16164316"],["15/21491/9900",82,"16164316"],
      ["15/21491/9901",115,"16164316"],["15/21491/9901",116,"11853544"],
    ]);
    const [west,mid,east,vod]=g.paths;
    expect(west?.axis[0]).toEqual(detstvaBerezLinkEvidence.connections.futurePolevaya);
    expect([west?.axis.at(-1),mid?.axis[0]]).toEqual(g.connections.polevayaSeamWest);
    expect([mid?.axis.at(-1),east?.axis[0]]).toEqual(g.connections.polevayaSeamEast);
    expect(east?.axis.at(-1)).toEqual(g.connections.tee);
    expect(vod?.axis.at(-1)).toEqual(g.connections.tee);
    expect(vod?.axis[0]).toEqual(g.connections.vodoprovodnayaNativeCap);
    expect(g.connections.vodoprovodnaya).toEqual([359.807,1238.324]);
    expect(g.paths.reduce((n,p)=>n+p.lengthM,0)).toBeCloseTo(329.913,3);
  });

  it("emits the new triangles once, without rewriting either connecting road", () => {
    expect(Object.keys(polevayaEastLinkBounds)).toEqual(["x1-z14","x2-z12","x2-z13","x2-z14","x3-z12"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(105);
    expect(patch.reduce((n,t)=>n+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
    expect(g.siteTrimAreaM2).toBeCloseTo(2.793,3);
    expect(g.reusedAreaM2).toBeCloseTo(4.289,3);
    let count=0;
    for(const [id,b] of Object.entries(polevayaEastLinkBounds)){
      const s=new Survey("near");count+=drawPolevayaEastLink(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x2-z12");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("polevaya.east-link"))).toBe(true);
  });

  it("streams 25 new source owners with all original pieces and without invented façades", () => {
    const groups=Object.entries(g.groups);
    expect(groups).toHaveLength(25);
    expect(groups.reduce((n,[,g])=>n+g.source.length,0)).toBe(30);
    expect(groups.every(([id])=>!Object.hasOwn(detstvaBerezLinkEvidence.groups,id))).toBe(true);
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
