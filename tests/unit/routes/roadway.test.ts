import { describe, expect, it } from "vitest";
import { buildRoadway, checkRoadJoin, roadPorts } from "@scenurgy/routes-pack/roadway";
import { roadway } from "@scenurgy/routes-pack/roadway/gallery";
import { checkJoin, routeFrame, routePort } from "@scenurgy/routes-pack/core";
import type { Point } from "@scenurgy/routes-pack/core";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** @param positions - Actual emitted XYZ. @param x - Probe x. @param z -
 * Probe z. @param indices - Optional optical draw indices.
 * @returns Highest surface under a vertical camera ray by independent
 * barycentric interpolation in XZ. No recipe metadata is used. */
function top(positions: Float32Array, x: number, z: number, indices?: GalleryMesh["indices"]) {
  let height = -Infinity;
  const at = (i: number): Point => {
    const j = 3 * (indices?.[i] ?? i);
    return [positions[j] ?? NaN, positions[j + 1] ?? NaN, positions[j + 2] ?? NaN];
  };
  for (let i = 0; i < (indices?.length ?? positions.length / 3); i += 3) {
    const a = at(i),
      b = at(i + 1),
      c = at(i + 2);
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      ex = c[0] - a[0],
      ez = c[2] - a[2];
    const det = dx * ez - dz * ex;
    if (!det) continue;
    const u = ((x - a[0]) * ez - (z - a[2]) * ex) / det,
      v = ((z - a[2]) * dx - (x - a[0]) * dz) / det;
    if (u >= -1e-7 && v >= -1e-7 && u + v <= 1 + 1e-7)
      height = Math.max(height, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
  }
  return height;
}
describe("roadway geometry", () => {
  it("cuts the intact surface at the pothole; wheel ray and optical ray hit the same depression", async () => {
    const model = await buildRoadway(
      { length: 8 },
      {
        lanes: 1,
        laneWidth: 3.55,
        holes: 1,
        holeDepth: 0.18,
        walkLeft: 0,
        walkRight: 1.2,
        curb: 0.18,
        crackDensity: 0,
      },
    );
    const basin = model.meshes.find((m) => m.surfaces?.some((s) => s.part.endsWith(".basin")));
    if (!basin) throw new Error("No actual depression");
    const at = basin.surfaces?.find((s) => s.part.endsWith(".basin"))?.firstIndex;
    const vertex = at === undefined ? undefined : basin.indices[at + 2];
    if (vertex === undefined) throw new Error("Missing basin triangles");
    const x = basin.positions[vertex * 3] ?? NaN,
      z = basin.positions[vertex * 3 + 2] ?? NaN;
    const physical = top(model.contact, x, z);
    expect(physical).toBeLessThan(-0.09);
    expect(Math.max(...model.meshes.map((m) => top(m.positions, x, z, m.indices)))).toBeCloseTo(
      physical,
      5,
    );
    expect(top(model.contact, 2.4, 2)).toBeCloseTo(0.18, 6);
    expect(top(model.contact, -2.4, 2)).toBe(-Infinity);
    expect(model.ports.find((p) => p.id === "end.right")?.center[1]).toBe(0.18);
  });
  it("preserves section and visible labels at all LODs away from the workshop", async () => {
    const path = { length: 43, bend: -67, rise: 2.1, bank: 5, heading: 26, easing: 1 };
    const edits = {
      lanes: 5,
      walkRight: 3.1,
      walkLeft: 0,
      laneWidth: 2.75,
      crossing: 3,
      holes: 0.28,
      seed: 901,
    };
    const levels = await Promise.all(
      ([0, 1, 2] as const).map((lod) => buildRoadway(path, edits, lod)),
    );
    expect(new Set(levels.map((b) => b.digest)).size).toBe(1);
    for (const out of levels) {
      expect(out.damaged).toBeGreaterThan(0);
      expect(out.meshes.length).toBeLessThan(12);
      expect(out.ports).toHaveLength(4);
      expect(out.construction.parts.some((p) => p.id === "roadway.run.lane.4")).toBe(true);
    }
    const end = routeFrame(path, 1);
    const second = roadPorts({ origin: end.center, length: 48, heading: -41, bank: 5 }, edits);
    const first = levels[0]?.ports.filter((p) => p.id.startsWith("end")) ?? [];
    expect(
      checkRoadJoin(
        first,
        second.filter((p) => p.id.startsWith("start")),
      ).ok,
    ).toBe(true);
    expect(
      checkRoadJoin(
        first,
        second.filter((p) => p.id === "start"),
      ).ok,
    ).toBe(false);
    const walk = first.find((p) => p.surface === "walk");
    if (!walk) throw new Error("Missing sidewalk");
    expect(
      checkJoin(
        walk,
        routePort({ length: 5, origin: walk.center, heading: -41, bank: 5 }, "start", 3.1, "walk"),
      ).ok,
    ).toBe(true);
  });
  it("exercises every complete preset and all three measured representations", async () => {
    for (const preset of roadway.presets) {
      const counts: number[] = [];
      for (const lod of [0, 1, 2]) {
        const out = await roadway.build({ ...preset.values, lod });
        counts.push(out.meshes.reduce((n, m) => n + m.indices.length / 3, 0));
        expect(out.meshes.every((m) => m.surfaces?.length)).toBe(true);
      }
      expect(counts[0] ?? 0).toBeGreaterThanOrEqual(counts[1] ?? Infinity);
      expect(counts[1] ?? 0).toBeGreaterThanOrEqual(counts[2] ?? Infinity);
    }
  });
  it("refuses folded arcs, buried basins and incompatible angle budgets", async () => {
    await expect(buildRoadway({ length: 3, bend: 90 }, { lanes: 6 })).rejects.toThrow(/radius/u);
    await expect(
      buildRoadway({ length: 12 }, { holes: 0.2, thickness: 0.12, holeDepth: 0.23 }),
    ).rejects.toThrow(/base/u);
    await expect(buildRoadway({ length: 12, rise: 10 })).rejects.toThrow(/grade/u);
  });
});
