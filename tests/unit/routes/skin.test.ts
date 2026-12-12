import { describe, expect, it } from "vitest";
import { cross, offset, routeFrame, routePort, shift } from "@scenurgy/routes-pack/core";
import { RouteSkin } from "@scenurgy/routes-pack/core/skin";
import type { Point } from "@scenurgy/routes-pack/core";

const path = { length: 7, bank: 9, rise: 1.2, heading: 13 };
const ports = [routePort(path, "start", 3, "walk"), routePort(path, "end", 3, "walk")];
const palette = { stone: { color: 0x677974, substance: "granite" } };
/** @param lod - Resident detail. @returns Two half-width independently pickable slabs. */
function writer(lod: 0 | 1 | 2) {
  const skin = new RouteSkin("probe", lod, palette);
  const a = routeFrame(path, 0),
    b = routeFrame(path, 1);
  for (const lane of [0, 1]) {
    const l = (lane - 1) * 1.5,
      r = lane * 1.5;
    skin.quad(
      "slab." + String(lane),
      "stone",
      offset(a, l),
      offset(b, l),
      offset(b, r),
      offset(a, r),
      true,
    );
  }
  if (lod === 0)
    skin.tri("stamp", "stone", offset(a, 0, 0.002), offset(b, 0, 0.002), offset(b, 1, 0.002));
  return skin;
}
describe("shared route resident writer", () => {
  it("preserves static contacts and socket basis while joining many picks into one draw", async () => {
    const levels = await Promise.all(
      ([0, 1, 2] as const).map((lod) => writer(lod).build(ports, path)),
    );
    const first = levels[0];
    if (!first) throw new Error("missing probe");
    expect(first.meshes).toHaveLength(1);
    expect(first.stats.triangles).toBe(5);
    expect(first.contact).toHaveLength(36);
    expect(first.meshes[0]?.surfaces?.map((s) => s.part)).toEqual([
      "probe.slab.0",
      "probe.slab.1",
      "probe.stamp",
    ]);
    for (const built of levels) {
      expect(built.digest).toBe(first.digest);
      expect(built.contact).toEqual(first.contact);
      expect(built.construction.slots.every((s) => s.substance === "routes:granite")).toBe(true);
      for (const [i, p] of built.construction.attachments.entries()) {
        const [x, y, z, w] = p.pose.rotation,
          v: Point = [x, y, z];
        // Independent quaternion action qd*q^-1 on local forward.
        const d: Point = [0, 0, 1],
          t = cross(v, d);
        const forward = shift(shift(d, t, 2 * w), cross(v, t), 2);
        const expected = ports[i];
        if (!expected) throw new Error("unknown port");
        forward.forEach((c, j) => {
          expect(c).toBeCloseTo(expected.forward[j] ?? NaN, 10);
        });
      }
    }
    expect((await writer(0).build(ports, path)).recipe.digest).toBe(first.recipe.digest);
  });
  it("refuses collapsed physical triangles, missing collision and cancel-fenced output", async () => {
    const empty = new RouteSkin("probe", 0, palette);
    expect(() => {
      empty.contactTri([1, 1, 1], [1, 1, 1], [2, 0, 1]);
    }).toThrow(RangeError);
    await expect(empty.build([], {})).rejects.toThrow(/missing physical/u);
    await expect(writer(0).build(ports, {}, AbortSignal.abort())).rejects.toThrow();
  });
});
