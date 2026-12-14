import { describe, expect, it } from "vitest";
import {
  openVectorGeneration,
  type Page,
  type PageGeneration,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { survey } from "./ground";

// Irregular hand-authored extent, not a named example. Both samples lie west
// of the interchange, away from ramps. Page positions and seed are fixed
// rather than searching the map for an especially full block.
const drawing: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 487431,
  context: { era: "modern", density: 0.92, cost: 0.77 },
  features: [
    {
      id: "quays",
      kind: "area",
      role: "city",
      points: [
        { x: -713, z: -619 },
        { x: 545, z: -719 },
        { x: 747, z: -520 },
        { x: 731, z: 675 },
        { x: 97, z: 751 },
        { x: -773, z: 603 },
      ],
    },
  ],
};

async function windowSurvey(session: PageGeneration, page: Page) {
  const load = async (address: Page) => {
    const result = await session.page({ page: address, lod: 2 });
    expect(result.issues).toEqual([]);
    return result;
  };
  const primary = await load(page);
  const all = [...primary.instances];
  // Include only advertised one-hop owners. Clipping their actual slabs to
  // the original page excludes neighbours not visible in this window.
  for (const owned of primary.dependencies) all.push(...(await load(owned)).instances);
  expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
  return survey(all, primary.bounds);
}

describe("Gross occupied ground on a signed city", () => {
  it("builds a dense, varied, taller core and a more residential fringe", async () => {
    const session = openVectorGeneration(drawing);
    const core = await windowSurvey(session, { x: -3, z: 0 });
    const outer = await windowSurvey(session, { x: -5, z: 0 });
    expect(core.coverage).toBeGreaterThanOrEqual(0.25);
    for (const area of [core, outer]) {
      expect(area.overlap).toBeLessThan(0.001);
      expect(area.measurements.length).toBeGreaterThanOrEqual(8);
    }
    expect(core.medianHeight).toBeGreaterThan(outer.medianHeight);
    expect(new Set(core.measurements.map((v) => v.classId)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(core.measurements.map((v) => Math.round(v.height))).size).toBeGreaterThanOrEqual(
      4,
    );
    // A rotated square grid still has just one orientation modulo 90 degrees.
    const oblique = core.measurements
      .map((v) => v.yaw)
      .filter((y) => Math.abs(Math.sin(2 * y)) > 0.1);
    expect(oblique.some((a) => oblique.some((b) => Math.abs(Math.sin(2 * (a - b))) > 0.1))).toBe(
      true,
    );
    const residential = outer.measurements.filter(
      (v) => v.classId === "house" || v.classId === "apartment",
    );
    expect(residential.length).toBeGreaterThan(outer.measurements.length / 2);
  }, 45_000);
});
