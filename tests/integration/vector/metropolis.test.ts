import { describe, expect, it } from "vitest";
import {
  openVectorGeneration,
  type Page,
  type PageResult,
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
  it("changes detail, never ownership or stock placement, on the same core page", async () => {
    const page = { x: -3, z: 0 };
    const session = openVectorGeneration(drawing);
    const poses = (result: PageResult) =>
      result.instances.map(({ id, classId, providerId, at, yaw }) => ({
        id,
        classId,
        providerId,
        at,
        yaw,
      }));
    const far = await session.page({ page, lod: 2 });
    expect(far.issues).toEqual([]);
    expect(far.instances.length).toBeGreaterThan(8);
    for (const lod of [1, 0] as const) {
      const frame = await session.page({ page, lod });
      // A near page may refuse the entire projection if it exceeds the
      // bounded worker envelope. This is not a successful near render.
      if (lod === 0 && frame.issues.length) {
        expect(frame.issues).toEqual([
          expect.objectContaining({ code: "budget", bounds: far.bounds }),
        ]);
        expect(frame.instances).toEqual([]);
        expect(frame.dependencies).toEqual([]);
        continue;
      }
      expect(frame.issues).toEqual([]);
      expect(frame.dependencies).toEqual(far.dependencies);
      expect(poses(frame)).toEqual(poses(far));
    }
  }, 30_000);
});
