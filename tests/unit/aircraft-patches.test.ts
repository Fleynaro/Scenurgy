import { it, expect } from "vitest";
import { Pen, type Part } from "@scenurgy/vehicles-pack/aircraft/patches";

/** @param sign - Reflection across X. @returns A planar sheet with a known
 * upward normal, independent of the direction of the first coordinate. */
function patch(sign: number): Part {
  return {
    id: sign > 0 ? "right" : "left",
    at: [0, 0, 0],
    last: 2,
    paints: ["wing"],
    type: "Wing",
    draw(m) {
      m.grid(
        "wing",
        5,
        4,
        (u, v) => [sign * u, 0, v],
        () => [0, 1, 0],
      );
    },
  };
}

it("shares patch corners across cells and retains the reflected owner in a single draw", () => {
  const parts = [patch(1), patch(-1)];
  const batches = new Pen(0).render(parts);
  expect(batches).toHaveLength(1);
  const batch = batches?.[0];
  if (!batch) throw Error("No skin");
  expect(batch.positions).toHaveLength(2 * 6 * 5 * 3);
  expect(batch.surfaces).toEqual([
    { slot: "right.wing", firstIndex: 0, indexCount: 120 },
    { slot: "left.wing", firstIndex: 120, indexCount: 120 },
  ]);
  const { indices, positions: p } = batch;
  for (let i = 0; i < indices.length; i += 3) {
    const a = Number(indices[i]) * 3,
      b = Number(indices[i + 1]) * 3,
      c = Number(indices[i + 2]) * 3;
    const x = (j: number) => Number(p[j]) - Number(p[a]),
      z = (j: number) => Number(p[j + 2]) - Number(p[a + 2]);
    expect(z(b) * x(c) - x(b) * z(c)).toBeCloseTo(0.05);
  }
  expect(new Pen(0).render(parts)).toEqual(batches);
});

it("rejects a short buffer lease before sampling and respects job cancellation", () => {
  const sheet = patch(1),
    budget = { bytes: 30 * 24 + 120 * 2, triangles: 40, work: 1 };
  expect(new Pen(0).render([sheet], undefined, budget)).toHaveLength(1);
  expect(
    new Pen(0).render([sheet], undefined, { ...budget, bytes: budget.bytes - 1 }),
  ).toBeUndefined();
  expect(() => new Pen(0).render([sheet], AbortSignal.abort())).toThrow();
});
