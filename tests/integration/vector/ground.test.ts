import { describe, expect, it } from "vitest";
import { createResolver, pageBounds } from "@scenurgy/generation-pack";
import { survey } from "./ground";

const bounds = pageBounds({ x: 0, z: 0 });

/** Same dimensions and seed, different economic context. Survey actual emitted
 * stone, walls and slabs, not the Director's desired footprint or colour. */
async function tower(cost: number) {
  const { asset, issue } = await createResolver()({
    id: "street-corner",
    seed: 92333,
    lod: 2,
    classId: "commercial",
    context: { era: "modern", gothic: 0.5, scifi: 0.7, royal: 0.9, cost },
    params: { width: 24, depth: 24, floors: 6, footprint: "rectangle", setbacks: 0 },
  });
  if (!asset) throw Error(issue.message);
  return { ...asset, id: "tower", at: { x: 64, y: 5, z: 64 }, yaw: 0.52 };
}

describe("Native stock evidence", () => {
  it("counts only ground union, clips a rotated building and detects actual overlaps", async () => {
    const building = await tower(0);
    const whole = survey([building], bounds);
    const clipped = survey([{ ...building, at: { ...building.at, x: 0 } }], bounds);
    const stacked = survey([building, { ...building, id: "duplicate" }], bounds);
    // A small lip over the authored rectangle is possible; six repeated upper
    // plates or clipping a rotated bounding box would fail these bounds.
    expect(whole.coverage * 128 ** 2).toBeGreaterThan(550);
    expect(whole.coverage * 128 ** 2).toBeLessThan(640);
    expect(clipped.coverage).toBeCloseTo(whole.coverage / 2, 4);
    expect(stacked.coverage).toBeCloseTo(whole.coverage, 7);
    expect(stacked.overlap).toBeCloseTo(whole.coverage * 128 ** 2, 4);
    expect(whole.medianHeight).toBeGreaterThan(12);
  });
  it("uses all mixed axes and changes real wall roughness without changing the pin", async () => {
    const cheap = await tower(0),
      expensive = await tower(0.85);
    for (const item of [cheap, expensive]) {
      expect(item.params).toMatchObject({
        floors: 6,
        width: 24,
        depth: 24,
        gothic: 0.5,
        scifi: 0.7,
        baroque: 0.9,
      });
    }
    const wall = (building: typeof cheap) =>
      building.meshes.find((m) => m.material === "buildings:finish.wall");
    expect(wall(cheap)?.roughness).toBeGreaterThan(Number(wall(expensive)?.roughness));
    expect(survey([cheap], bounds).coverage).toBeCloseTo(survey([expensive], bounds).coverage);
  });
});
