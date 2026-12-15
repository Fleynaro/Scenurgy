import { expect, it, describe } from "vitest";
import { raisedCrossing } from "../../asset-packs/generation/urban/interchange";
import { projectStreet } from "../../asset-packs/generation/urban/projection";
import type { RouteSpec } from "../../asset-packs/generation/urban/types";

/** @param route - Finished station graph. @param start - Any station,
 * including the middle of a slip. @returns Stations legally reachable
 * from this point, respecting one-way transfers. */
function reach(route: RouteSpec, start: number) {
  const visited = new Set([start]);
  for (const i of visited) {
    for (const { from, to, use } of route.links) {
      if (from === i) visited.add(to);
      if (to === i && use !== "ramp") visited.add(from);
    }
  }
  return visited.size;
}

describe("street distributors", () => {
  it.each([2, 4] as const)(
    "retains eight external lanes with %d continuous directional bypasses",
    (feeders) => {
      for (const turn of [8, 15]) {
        const route = raisedCrossing({
          feeders,
          across: turn === 8 ? 84 : 79,
          along: turn === 8 ? 111 : 115,
          turn,
          rise: 6.48,
        });
        const bypass = route.links.filter((l) => l.use === "ramp" && !l.deck);
        expect(bypass).toHaveLength(2 * feeders);
        for (const i of route.nodes.keys()) expect(reach(route, i)).toBe(route.nodes.length);
        for (const lod of [0, 1, 2] as const) {
          const model = projectStreet(route, {}, lod);
          expect(model.grade).toBeLessThanOrEqual(0.1);
          expect(model.ports.filter((p) => p.surface === "road")).toHaveLength(8);
          expect(model.gaps).toHaveLength(1);
          expect(model.gaps[0]?.metres).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );
  it("does not accept an isolated cycle as a receiving street", () => {
    const route: RouteSpec = {
      nodes: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 55 },
        { x: 55, y: 0, z: 55 },
        { x: 55, y: 0, z: 0 },
      ],
      links: [0, 1, 2, 3].map((from) => ({ from, to: (from + 1) % 4, use: "ramp", width: 5.6 })),
    };
    expect(() => projectStreet(route, {}, 1)).toThrow(/receiving street/u);
  });
});
