import { describe, expect, it } from "vitest";
import { bridgeDeckPorts, buildBridge } from "@scenurgy/routes-pack/bridges";
import { bridges } from "@scenurgy/routes-pack/bridges/gallery";
import { checkJoin, offset, routePort } from "@scenurgy/routes-pack/core";
import type { Point, RoutePath } from "@scenurgy/routes-pack/core";

const alignment: RoutePath = {
  origin: [17, 9, -11],
  length: 47,
  heading: 29,
  bend: -45,
  rise: 3,
  easing: 1,
  bank: 4,
};
/** @param vertices - XYZ contact stream, no dependence on recipe port metadata.
 * @param p - Independent corner. @returns Whether the real surface samples reach it. */
function hasPoint(vertices: Float32Array, p: Point) {
  for (let i = 0; i < vertices.length; i += 3) {
    if (
      Math.hypot(
        (vertices[i] ?? NaN) - p[0],
        (vertices[i + 1] ?? NaN) - p[1],
        (vertices[i + 2] ?? NaN) - p[2],
      ) < 1e-5
    )
      return true;
  }
  return false;
}
describe("modular bridge builder", () => {
  it("honours the actual deck section on an unseen climbing, banking and turning span", async () => {
    const inputs = {
      trussHeight: 2.1,
      railRows: 4,
      panelLength: 3.75,
      shaftSpread: 0.45,
      piers: 2,
    };
    const built = await Promise.all(
      ([0, 1, 2] as const).map((lod) => buildBridge(alignment, 8, inputs, lod)),
    );
    const [fine, medium, far] = built;
    if (!fine || !medium || !far) throw new Error("Missing LOD");
    expect(fine.stats.triangles).toBeGreaterThan(medium.stats.triangles);
    expect(medium.stats.triangles).toBeGreaterThan(far.stats.triangles);
    for (const b of built) {
      expect(b.digest).toBe(fine.digest);
      expect(b.supports).toHaveLength(4);
      expect(b.ports).toHaveLength(2);
      for (const port of b.ports)
        for (const side of [-4, 4]) expect(hasPoint(b.contact, offset(port, side))).toBe(true);
      expect(
        b.construction.slots.some((s) => s.part.startsWith("bridge.span.right.bay.1.diagonal")),
      ).toBe(true);
      expect(b.meshes.length).toBeLessThan(8);
    }
    const out = bridgeDeckPorts(alignment, 8)[1];
    if (!out) throw new Error("No output");
    const mate = routePort(
      { length: 13, heading: -16, bank: 4, origin: out.center },
      "start",
      8,
      "deck",
    );
    expect(checkJoin(out, mate)).toEqual({ ok: true });
    expect(checkJoin(out, { ...mate, width: 9 }).ok).toBe(false);
  });
  it("covers every preset as complete editable data", async () => {
    for (const preset of bridges.presets) {
      for (const lod of [0, 1, 2]) {
        const model = await bridges.build({ ...preset.values, lod });
        expect(model.facts?.Ports).toBe(2);
        expect(model.facts?.Triangles).toBeGreaterThan(0);
        expect(model.meshes.every((m) => m.surfaces?.length)).toBe(true);
      }
    }
  });
  it("refuses buried support, excessive curvature and unsupported towers", async () => {
    await expect(buildBridge(alignment, 8, { footY: 18 })).rejects.toThrow(/pierce/u);
    await expect(buildBridge({ ...alignment, length: 4, bend: 145 }, 8)).rejects.toThrow(/radius/u);
    await expect(buildBridge(alignment, 8, { piers: 0, towerHeight: 8 })).rejects.toThrow(/pier/u);
  });
});
