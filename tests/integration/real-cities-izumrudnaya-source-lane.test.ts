import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawIzumrudnayaSourceLane, izumrudnayaSourceLaneBounds, izumrudnayaSourceLaneEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/izumrudnaya-source-lane";
import {southwestMidOwnerCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/cells";

function area([a, b, c]: number[][]) {
  return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
describe("the ground-level archived Izumrudnaya street", () => {
  it("preserves #37 and measures positive contacts against both earlier roads", () => {
    expect(g.paths.map(p=>[p.tile,p.row,p.id])).toEqual([["15/21490/9901",37,"7830550"]]);
    const [a]=g.paths;
    expect(a?.axis[0]).toEqual([151.105,954.781]);
    expect(a?.axis.at(-1)).toEqual([105.406,1036.056]);
    expect(g.connections.eastReceivingAxis).toEqual([151.166,954.692]);
    expect(g.connections.eastAxisOffsetM).toBeCloseTo(.107962,6);
    expect(g.connections.contactRadiusM).toBe(3);
    expect(g.connections.eastExistingPavementOverlapM2).toBeCloseTo(7.612,3);
    expect(g.connections.westExistingPavementOverlapM2).toBeCloseTo(8.084,3);
    expect(g.streetLabel).toMatchObject({row:31,id:"446449",name:"Изумрудная"});
    expect(g.routeLengthM).toBeCloseTo(93.26,3);
  });

  it("emits only the new unclashed road polygons in its two game owners", () => {
    expect(Object.keys(izumrudnayaSourceLaneBounds)).toEqual(["x1-z9","x1-z10"]);
    const patch=Object.values(g.cells).flat();
    expect(patch).toHaveLength(160);
    expect(Math.abs(patch.reduce((n,t)=>n+area(t),0)-g.roadAreaM2)).toBeLessThan(.10);
    expect(g.siteTrimAreaM2).toBeCloseTo(22.62,3);
    expect(g.reusedAreaM2).toBeCloseTo(15.698,3);
    let count=0;
    for(const [id,b] of Object.entries(izumrudnayaSourceLaneBounds)){
      const s=new Survey("near");count+=drawIzumrudnayaSourceLane(s,id);
      for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
        expect(m.positions[i]!).toBeGreaterThanOrEqual(b[0]-.001);
        expect(m.positions[i]!).toBeLessThanOrEqual(b[2]+.001);
        expect(m.positions[i+2]!).toBeGreaterThanOrEqual(b[1]-.001);
        expect(m.positions[i+2]!).toBeLessThanOrEqual(b[3]+.001);
      }
    }
    expect(count).toBe(patch.length);
    const s=new Survey("near");drawNorthwestPublicBranches(s,"x1-z10");
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("izumrudnaya.source-lane"))).toBe(true);
  });

  it("adds seven independent group IDs and keeps both pieces of the multipart house", () => {
    const groups=Object.entries(g.groups);
    const otherOwners=new Set(Object.values(southwestMidOwnerCells).flat());
    expect(groups).toHaveLength(7);
    expect(groups.reduce((sum,[,o])=>sum+o.source.length,0)).toBe(8);
    expect(g.groups["3302441345"].source.map(p=>p[1])).toEqual([565,570]);
    for(const [id,part] of groups){
      expect(otherOwners.has(id)).toBe(false);
      expect(northwestHousing[id]?.bounds).toEqual(part.bounds);
      expect(northwestHousingCards.filter(c=>c.id.endsWith(id))).toHaveLength(1);
      const s=new Survey("near");drawNorthwestHousing(s,part.owner);
      const own=s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".b"+id+"."));
      expect(own.some(r=>r.part.endsWith(".roof"))).toBe(true);
      expect(own.every(r=>!/window|door|entrance/i.test(r.part))).toBe(true);
    }
  });
});
