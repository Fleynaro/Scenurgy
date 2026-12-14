import { describe, expect, it } from "vitest";
import { generatePage, type Area, type Pin } from "@scenurgy/generation-pack";

const p = (x: number, z: number) => ({ x, z });
const rect = (x: number, z: number, u: number, v: number) => [p(x, z), p(u, z), p(u, v), p(x, v)];
const outer: Area = {
  kind: "area",
  role: "context",
  id: "middle",
  points: rect(-200, 4, -80, 92),
  context: { royal: 0.2, gothic: 0.6 },
};
const pin: Pin = {
  kind: "point",
  role: "object",
  id: "household",
  at: p(-169, 47),
  need: { classId: "house" },
};
const render = (...features: Area[]) =>
  generatePage({
    map: { version: 1, seed: 6920, mode: "exterior", features: [...features, pin] },
    page: p(-2, 0),
    lod: 2,
  });

describe("Director context independence", () => {
  it.each([
    ["equal geometry", outer.points, outer.points],
    ["partially overlapping unequal areas", outer.points, rect(-178, 16, -155, 136)],
    // All four child vertices and every edge midpoint lie inside. Its top
    // edge crosses a narrow notch off centre: this is *not* containment.
    [
      "concave notch",
      [
        p(-200, 4),
        p(-80, 4),
        p(-80, 92),
        p(-125, 92),
        p(-125, 55),
        p(-131, 55),
        p(-131, 92),
        p(-200, 92),
      ],
      rect(-190, 30, -100, 72),
    ],
  ] as const)("attributes incompatible equal-rank values for %s", async (_, a, b) => {
    const left = { ...outer, points: a };
    for (const id of ["z-last", "a-first"]) {
      const right = { ...outer, id, points: b, context: { royal: 0.8 } };
      const result = id === "z-last" ? await render(left, right) : await render(right, left);
      const issue = result.issues.find((i) => i.code === "conflict");
      expect(issue?.message).toContain(outer.id);
      expect(issue?.message).toContain(id);
      expect(issue?.message).toContain("royal");
      expect(issue?.bounds).toEqual({ min: pin.at, max: pin.at });
      expect(result.instances.some((i) => i.source === pin.id)).toBe(false);
    }
  });
  it("merges compatible axes and honours intentional zero, containment and priority", async () => {
    const inner = {
      ...outer,
      id: "borough",
      points: rect(-194, 18, -140, 79),
      context: { royal: 0, cost: 0.55 },
    };
    const overlay = {
      ...outer,
      id: "ward",
      points: rect(-178, 16, -155, 84),
      context: { royal: 0, scifi: 0.25 },
    };
    const first = await render(inner, overlay, outer);
    const second = await render(overlay, inner, { ...outer, priority: 2 });
    for (const [result, royal] of [
      [first, 0],
      [second, 0.2],
    ] as const) {
      expect(result.issues).toEqual([]);
      expect(result.instances.find((i) => i.source === pin.id)?.context).toMatchObject({
        gothic: 0.6,
        royal,
        cost: 0.55,
        scifi: 0.25,
      });
    }
  });
});
