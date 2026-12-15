import { describe, expect, it } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  pageBounds,
  type Area,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, streets } from "@scenurgy/generation-pack/urban";

const p = (x: number, z: number) => ({ x, z });
const box = (x: number, z: number, w: number, d: number) => [
  p(x, z),
  p(x + w, z),
  p(x + w, z + d),
  p(x, z + d),
];
const core: Area = {
  kind: "area",
  role: "city",
  id: "resident",
  points: box(-384, -384, 768, 768),
};
const page = p(-4, 0);

/** A straight west edge lies on a signed page seam; the immediately
 * adjacent page contains no part of the drawn city core. */
function map(spread: number, extra: Area[] = []): VectorMap {
  return {
    mode: "exterior",
    version: 1,
    seed: 851,
    context: { era: "modern", density: 0.86, urbanSpread: spread, warmth: 0.8 },
    features: [core, ...extra],
  };
}

/** @param drawing - Synthetic public document.
 * @param address - Signed 128 m observation page.
 * @returns Exact planner shapes, including unowned protective margins. */
function sample(drawing: VectorMap, address: XZ = page) {
  const bounds = pageBounds(address);
  const contextAt = () => drawing.context ?? {};
  const input = {
    map: drawing,
    page: address,
    bounds,
    lod: 2 as const,
    resolve: createResolver(),
    reservations: [],
    contextAt,
  };
  const surface = surfaceFor(drawing);
  const graph = streets(input, surface);
  const lots = frontages(graph, input, surface);
  return {
    surface,
    roads: graph.kept.filter((r) => r.source === core.id),
    lots: lots.filter((l) => l.source === core.id),
  };
}
describe("Real low-rise neighbourhoods beyond a signed city outline", () => {
  it("retains precise cores on zero spread and fades through whole occupied plots on suitable land", () => {
    const hard = sample(map(0));
    const soft = sample(map(1));
    const west = soft.lots.filter((l) => l.at.x < -384 && l.at.z >= 0 && l.at.z < 128);
    expect(hard.lots.some((l) => l.bounds.min.x < -384)).toBe(false);
    expect(hard.roads.some((r) => r.bounds.min.x < -384)).toBe(false);
    expect(soft.roads.some((r) => r.b.x < -400)).toBe(true);
    expect(west.length).toBeGreaterThan(2);
    for (const l of west) {
      expect(l.bounds.min.x).toBeGreaterThan(-499);
      expect(soft.surface.urbanityAt(l.at)).toBeLessThan(0.12);
      expect(soft.surface.groundAt(l.at)).toBeCloseTo(5, 5);
    }
    const seen = sample(map(1), p(-3, 0)).lots;
    const repeats = seen.filter((l) => west.some((other) => other.id === l.id));
    expect(repeats.length).toBeGreaterThan(0);
    for (const l of repeats) expect(l).toEqual(west.find((other) => other.id === l.id));
  });
  it("reserves the whole zero-density overlay and the dry marine strip, not just anchor points", () => {
    for (const role of ["context", "sea", "forest"] as const) {
      const stop: Area = {
        id: "no-build",
        role,
        kind: "area",
        points: box(-810, -810, 426, 1620),
        ...(role === "context" && { context: { density: 0 } }),
      };
      const { lots, roads } = sample(map(1, [stop]), p(-3, 0));
      const limit = role === "sea" ? -352 : -384;
      expect(lots.length).toBeGreaterThan(0);
      expect(roads.length).toBeGreaterThan(0);
      expect(lots.every((l) => l.bounds.min.x >= limit)).toBe(true);
      expect(roads.every((r) => r.bounds.min.x >= limit)).toBe(true);
    }
  });
  it("builds actual homes on the same auxiliary page at different detail levels", async () => {
    const g = openVectorGeneration(map(1));
    const residents = async (lod: 1 | 2) => {
      const native = await g.page({ page, lod });
      expect(native.issues).toEqual([]);
      const homes = native.instances.filter((i) => i.classId === "house" && i.source === core.id);
      expect(homes.length).toBeGreaterThan(1);
      return homes.map(({ id, providerId, at, yaw, params }) => ({
        id,
        providerId,
        at,
        yaw,
        params,
      }));
    };
    expect(await residents(1)).toEqual(await residents(2));
  }, 30000);
});
