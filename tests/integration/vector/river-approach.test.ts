import { expect, it } from "vitest";
import { pageBounds } from "@scenurgy/generation-pack";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { riverCases } from "./river-scenarios";

function sockets(p: RoadPiece) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return p.route.nodes.map((n) =>
    [p.at.x + c * n.x + s * n.z, p.at.y + n.y, p.at.z - s * n.x + c * n.z]
      .map((v) => Math.round(v * 1e6))
      .join(":"),
  );
}
it("prices both mouth cuts before adding a last-mile street, without shifting a drawn socket", () => {
  const base = riverCases().deck;
  const map = { ...base, context: { ...base.context, density: 0.84 } };
  const surface = surfaceFor(map);
  const neighbour = {
    id: "neighbour",
    bounds: { min: { x: -607, z: -227 }, max: { x: -595, z: -218 } },
  };
  // The initially closest outlet has just 22.95 m for 10.1 + 13.6 m
  // of angled sidewalks. A reserved second choice must select a third.
  const survey = (x: number, blocked: boolean) => {
    const plan = streets(
      { bounds: pageBounds({ x, z: -2 }), map, reservations: blocked ? [neighbour] : [] },
      surface,
    );
    expect(plan.issues).toEqual([]);
    const hub = plan.pieces.find(
      (p) => p.classId === "junction" && p.at.x === -553 && p.at.z === -221,
    );
    if (!hub) throw Error("lost the authored street endpoint");
    const approach = plan.pieces.find(
      (p) =>
        p.classId === "road" &&
        p.source === "boulevard" &&
        p.id.includes("approach") &&
        Math.hypot(p.at.x + 553, p.at.z + 221) < 110,
    );
    if (!approach) throw Error("lost the compatible alternative outlet");
    const [a, b] = approach.route.nodes;
    if (!a || !b) throw Error("missing asphalt sockets");
    expect(Math.hypot(b.z - a.z, b.x - a.x)).toBeGreaterThanOrEqual(2);
    const ends = sockets(approach);
    expect(ends.some((q) => sockets(hub).includes(q))).toBe(true);
    for (const q of ends)
      expect(plan.pieces.some((p) => p.classId === "junction" && sockets(p).includes(q))).toBe(
        true,
      );
    return { hub, approach };
  };
  const free = survey(-5, false),
    occupied = survey(-5, true);
  expect(free).toEqual(survey(-6, false));
  expect(occupied).toEqual(survey(-4, true));
  expect(free.approach.at.x).toBeLessThan(-590);
  expect(occupied.approach.at.x).toBeGreaterThan(-580);
  expect(occupied.approach.at.z).toBeGreaterThan(-200);
});
