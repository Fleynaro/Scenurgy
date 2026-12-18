import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing, northwestHousing, northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawDetstvaBerezLink, detstvaBerezLinkBounds, detstvaBerezLinkEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/detstva-berezovaya-link";
import {westDetstvaLoopEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-detstva-loop";

const distance = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
const faceArea = ([a, b, c]: number[][]) =>
  Math.abs((b![0]! - a![0]!) * (c![1]! - a![1]!) - (b![1]! - a![1]!) * (c![0]! - a![0]!)) * .5;

describe("archive link between western Detstva and Berezovaya", () => {
  it("uses both named source roads with their unchanged joins and explicit western spur endpoint", () => {
    expect(g.paths.map(p => [p.tile, p.row, p.id])).toEqual([
      ["15/21491/9900", 71, "20324949"], ["15/21490/9900", 17, "20324949"],
      ["15/21491/9900", 70, "16164318"], ["15/21490/9900", 16, "16164318"],
    ]);
    const [eastD, westD, eastB, westB] = g.paths;
    expect(eastD?.axis[0]).toEqual(westDetstvaLoopEvidence.connections.turn);
    expect(eastB?.axis[0]).toEqual([321.721, 1295.36]);
    expect(westD?.axis.at(-1)).toEqual(g.connections.futurePolevaya);
    expect(westB?.axis.at(-1)).toEqual(g.connections.westTurn);
    expect(g.connections.detstvaPageSeam).toEqual([eastD?.axis.at(-1), westD?.axis[0]]);
    expect(g.connections.berezovayaPageSeam).toEqual([eastB?.axis.at(-1), westB?.axis[0]]);
    for (const [a, b] of [g.connections.detstvaPageSeam, g.connections.berezovayaPageSeam])
      expect(distance(a!, b!)).toBeCloseTo(.04, 2);
    expect(g.connections.westTurnCenterlineGapM).toBeCloseTo(.2876, 4);
    expect(g.paths.reduce((sum, p) => sum + p.lengthM, 0)).toBeCloseTo(340.519, 3);
    expect(g.siteTrimAreaM2).toBeCloseTo(39.395, 3);
    expect(g.reusedAreaM2).toBeCloseTo(8.190, 3);
  });

  it("draws the new carved surface once and keeps triangle owners within their cells", () => {
    const patches = Object.values(g.cells).flat();
    expect(patches.reduce((sum, t) => sum + faceArea(t), 0)).toBeCloseTo(g.roadAreaM2, 1);
    expect(Object.keys(detstvaBerezLinkBounds)).toEqual(["x1-z14","x1-z15","x2-z13","x2-z14","x2-z15","x3-z13"]);
    let total = 0;
    for (const [key, box] of Object.entries(detstvaBerezLinkBounds)) {
      const survey = new Survey("near");
      total += drawDetstvaBerezLink(survey, key);
      for (const m of survey.model().meshes) {
        for (let i=0; i<m.positions.length; i+=3) {
          expect(m.positions[i]!).toBeGreaterThanOrEqual(box[0]-.001);
          expect(m.positions[i]!).toBeLessThanOrEqual(box[2]+.001);
          expect(m.positions[i+2]!).toBeGreaterThanOrEqual(box[1]-.001);
          expect(m.positions[i+2]!).toBeLessThanOrEqual(box[3]+.001);
        }
      }
    }
    const s = new Survey("mid"); drawNorthwestPublicBranches(s, "x1-z15");
    expect(s.model().meshes.flatMap(m => m.surfaces ?? []).some(x => x.part.includes("detstva.berezovaya-link"))).toBe(true);
    expect(total).toBe(patches.length);
  });

  it("keeps all 33 nearby whole buildings and their 40 source parts separate from the prior loop", () => {
    const entries = Object.entries(g.groups);
    expect(entries).toHaveLength(33);
    expect(entries.reduce((sum, [, h]) => sum + h.source.length, 0)).toBe(40);
    expect(entries.every(([id]) => !Object.hasOwn(westDetstvaLoopEvidence.groups, id))).toBe(true);
    expect([...new Set(entries.flatMap(([, h]) => h.source.map(p => p[3])))].sort()).toEqual([3,6]);
    for (const [id, g] of entries) {
      expect(northwestHousing[id]?.bounds).toEqual(g.bounds);
      expect(northwestHousingCards.filter(c => c.id.endsWith(id))).toHaveLength(1);
      const s = new Survey("near"); drawNorthwestHousing(s, g.owner);
      const p = s.model().meshes.flatMap(m => m.surfaces ?? []).filter(r => r.part.includes(".b"+id+"."));
      expect(p.some(r => r.part.endsWith(".roof"))).toBe(true);
      expect(p.every(r => !/window|door|entrance/i.test(r.part))).toBe(true);
    }
  });
});
