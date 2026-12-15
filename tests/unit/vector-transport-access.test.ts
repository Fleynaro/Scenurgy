import { expect, it } from "vitest";
import { pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";
import { urbanExamples } from "../../apps/client/generation/urban-examples";

/** @param seed - An editable city map, not a synthetic list of graph nodes.
 * @returns A fresh signed-page survey, independent of the order of requests. */
function sample(seed: number) {
  const map = urbanExamples.find((e) => e.map.seed === seed)?.map;
  if (!map) throw Error("City drawing missing");
  const surface = surfaceFor(map);
  return (x: number, z: number) =>
    streets({ map, bounds: pageBounds({ x, z }), reservations: [] }, surface);
}

it("retains both directions of a drawn rail corridor and physically feeds it from the street grid", () => {
  const survey = sample(418),
    cells = new Map<string, string>(),
    through = new Set<string>();
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) {
      const { issues, pieces } = survey(x, z);
      expect(issues).toEqual([]);
      for (const { id, route, classId } of pieces) {
        if (!route.tram || classId !== "junction" || route.links.length < 3) continue;
        const snapshot = JSON.stringify(route);
        if (cells.has(id)) expect(cells.get(id)).toBe(snapshot);
        cells.set(id, snapshot);
        expect(route.tram).toHaveLength(1);
        if (route.links.some((link) => link.width <= 10.6)) through.add(id);
      }
    }
  expect(through.size).toBeGreaterThan(1);
});

it("keeps terminal sockets stable at the edge of the coastal survey and admits both large arterial crossings", () => {
  const coast = sample(588),
    exchange = sample(1169);
  const owned = coast(2, 4).pieces.filter((p) => p.classId === "junction");
  const remote = new Map(coast(3, 4).pieces.map((p) => [p.id, p.route]));
  const overlap = owned.filter((p) => remote.has(p.id));
  expect(overlap.length).toBeGreaterThan(1);
  for (const p of overlap) expect(remote.get(p.id)).toEqual(p.route);
  for (const x of [0, 1])
    for (const z of [-1, 0, 1]) {
      const plan = exchange(x, z);
      expect(plan.issues).toEqual([]);
    }
});

it("does not fabricate local access through a zero-density town", () => {
  const map: VectorMap = {
    version: 1,
    seed: 20,
    mode: "exterior",
    context: { density: 0 },
    features: [
      {
        id: "Town",
        kind: "area",
        role: "city",
        points: [
          { x: -400, z: -400 },
          { x: 400, z: -400 },
          { x: 400, z: 400 },
          { x: -400, z: 400 },
        ],
      },
      {
        id: "Axis",
        kind: "line",
        role: "road",
        points: [
          { x: -316, z: 35 },
          { x: 360, z: 45 },
        ],
        width: 14,
      },
    ],
  };
  const plan = streets(
    { map, bounds: pageBounds({ x: 0, z: 0 }), reservations: [] },
    surfaceFor(map),
  );
  expect(plan.issues).toEqual([]);
  expect(plan.pieces.length).toBeGreaterThan(0);
  expect(plan.pieces.every((p) => p.source === "Axis" && p.classId === "road")).toBe(true);
});
