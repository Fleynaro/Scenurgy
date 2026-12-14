import { expect, it } from "vitest";
import { buildFlight, flightProfiles } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet } from "../../../apps/client/games/space/fleet";

// Values count authored cosmetic endpoints, not lore or an inventory.
const fixtures = new Map([
  ["x-wing", 4],
  ["y-wing", 4],
  ["arc-170", 2],
  ["tie-fighter", 2],
  ["tie-interceptor", 4],
  ["tie-bomber", 2],
  ["slave-i", 4],
  ["cr90", 8],
  ["venator", 16],
]);
it.each(flightProfiles)(
  "accepts only visible light anchors on $id",
  async ({ id }) => {
    const { groups, profile, center, half } = await buildFlight(id);
    const expected = fixtures.get(id) ?? 0;
    expect(groups[0]?.anchors.length ?? 0).toBe(expected);
    expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
    for (const g of groups) {
      expect(g.emission).toEqual(profile.emission);
      expect(g.directions).toHaveLength(g.anchors.length);
      expect(new Set(g.anchors.map((p) => p.join(","))).size).toBe(g.anchors.length);
      for (const [i, p] of g.anchors.entries()) {
        for (const k of [0, 1, 2] as const)
          expect(Math.abs(p[k] - center[k])).toBeLessThanOrEqual(half[k] + 0.0001);
        const dir = g.directions?.[i];
        if (!dir) throw Error("Missing local direction");
        expect(Math.hypot(...dir)).toBeCloseTo(1, 5);
        if (id === "venator") expect(Math.sign(p[0]) * dir[0]).toBeGreaterThan(0.99);
        if (id === "x-wing") expect(dir[2]).toBeGreaterThan(0.99);
      }
    }
    if (groups.length > 1)
      expect(groups.slice(1).flatMap((g) => g.anchors)).toEqual(groups[0]?.anchors);
  },
  30000,
);

it("uses deployed and folded tips, never the collision centre or a stripped part", async () => {
  const [open, closed, bare] = await Promise.all(
    [100, 0, -1].map((opening) =>
      buildFlight("x-wing", { values: opening < 0 ? { spires: false } : { opening } }),
    ),
  );
  const a = open?.groups[0]?.anchors[0],
    b = closed?.groups[0]?.anchors[0];
  if (!a || !b) throw Error("Missing foil lamps");
  expect(a[1]).toBeGreaterThan(b[1] + 0.5);
  expect(a[2]).toBeCloseTo(b[2], 4);
  expect(bare?.groups).toEqual([]);
  expect((await buildFlight("venator", { lod: "far" })).groups).toEqual([]);
  expect(
    (await buildFlight("y-wing", { values: { noseTips: false, fragments: false } })).groups,
  ).toEqual([]);
}, 30000);

it("transfers just the selected pilot's optical groups to the game", async () => {
  const pilot = { model: "star-wars/x-wing" };
  const { ships } = await buildFleet({
    pilot,
    contacts: [pilot],
    quality: "eco",
    materials: "eco",
    seed: 0,
  });
  expect(structuredClone(ships[0]?.groups)?.[0]?.anchors).toHaveLength(4);
  expect(ships[1]?.groups).toBeUndefined();
}, 30000);
