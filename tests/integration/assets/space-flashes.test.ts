import { expect, it } from "vitest";
import { buildFlight, flightProfiles } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet } from "../../../apps/client/games/space/fleet";

// Values count authored cosmetic endpoints, not lore or an inventory.
const fixtures = new Map([
  ["v19-torrent", 2],
  ["x-wing", 4],
  ["y-wing", 4],
  ["droid-tri-fighter", 4],
  ["arc-170", 2],
  ["tie-fighter", 2],
  ["tie-interceptor", 4],
  ["tie-bomber", 2],
  ["slave-i", 4],
  ["hmp-droid-gunship", 7],
  ["cr90", 8],
  ["venator", 16],
  ["alpha3-vwing", 4],
  ["a-wing", 2],
  ["delta-7", 2],
  ["eta-2-jedi-starfighter", 2],
  ["laat-gunship", 2],
  ["lambda", 4],
  ["naboo-n1-starfighter", 2],
  ["munificent", 2],
  ["millennium-falcon", 4],
  ["vulture-droid", 4],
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

it.each([
  "eta-2-jedi-starfighter",
  "naboo-n1-starfighter",
  "delta-7",
  "lambda",
  "laat-gunship",
  "millennium-falcon",
  "munificent",
  "vulture-droid",
])(
  "follows only rendered trim at all three detail levels on %s",
  async (id) => {
    const near = await buildFlight(id);
    const mid = await buildFlight(id, { lod: "mid" });
    const far = await buildFlight(id, { lod: "far" });
    const points = near.groups[0]?.anchors;
    if (!points) throw Error("Missing optical trim");
    expect(mid.groups[0]?.anchors).toHaveLength(points.length);
    for (const [i, p] of points.entries()) {
      expect(Math.abs(p[0])).toBeGreaterThan(0.1);
      expect(
        points.some(
          (q) =>
            Math.abs(q[0] + p[0]) < 1e-4 &&
            Math.abs(q[1] - p[1]) < 1e-4 &&
            Math.abs(q[2] - p[2]) < 1e-4,
        ),
      ).toBe(true);
      for (const k of [0, 1, 2] as const)
        expect(mid.groups[0]?.anchors[i]?.[k]).toBeCloseTo(p[k], 4);
      expect(near.groups[0]?.directions?.[i]?.[2]).toBeGreaterThan(0.8);
    }
    if (["laat-gunship", "munificent", "millennium-falcon"].includes(id))
      expect(far.groups[0]?.anchors).toHaveLength(points.length);
    else expect(far.groups).toEqual([]);
  },
  30000,
);
it("binds custom hulls to the original mesh trim, not the default dimensions", async () => {
  const light = async (id: string, values: Record<string, number>) =>
    (await buildFlight(id, { values })).groups[0]?.anchors[1];
  const sleek = await light("naboo-n1-starfighter", { noseWidth: 83 });
  const full = await light("naboo-n1-starfighter", { noseWidth: 118 });
  if (!sleek || !full) throw Error("Missing chrome");
  expect(full[0]).toBeGreaterThan(sleek[0]);
  expect(full[2]).toBeCloseTo(sleek[2], 5);
  const eta = await light("eta-2-jedi-starfighter", { lift: 0.14, forkGap: 120 });
  expect(eta?.[2]).toBeCloseTo(2.726, 4);
  const transport = await light("laat-gunship", { length: 22 });
  expect(transport?.[2]).toBeCloseTo(11, 4);
}, 30000);
it("does not move the four crescent lights to the hull seam when a saucer is stretched", async () => {
  const { groups } = await buildFlight("millennium-falcon", {
    values: { length: 41.25, beam: 107 },
  });
  expect(groups.map((g) => g.id)).toEqual(["all", "upper", "lower"]);
  for (const [j, bank] of groups.slice(1).entries()) {
    expect(bank.anchors).toHaveLength(2);
    for (const [i, sample] of bank.anchors.entries()) {
      expect(sample[0]).toBeCloseTo((i === 0 ? -1 : 1) * 4 * 0.04125 * 1.07, 5);
      expect(sample[1]).toBeCloseTo((j === 0 ? 1 : -1) * 95.5 * 0.04125, 5);
      expect(sample[2]).toBeCloseTo(-26 * 0.04125, 5);
    }
  }
}, 30000);

it("tracks the frontmost pair over the recessed bay including fleet-scale drawings", async () => {
  const { groups } = await buildFlight("munificent", {
    values: { length: 1000, beam: 115 },
    lod: "far",
  });
  const rail = groups[0]?.anchors[1];
  expect(rail?.[0]).toBeCloseTo(10.35, 4);
  expect(rail?.[1]).toBeCloseTo(37.5, 4);
  expect(rail?.[2]).toBeCloseTo(404, 4);
}, 30000);
it("keeps split-wing trim inside the taper on a deep, narrow cleft", async () => {
  const { groups } = await buildFlight("vulture-droid", {
    values: { length: 8, height: 2, span: 7, cleft: 0.12, taper: 0.42, lobeWidth: 1 },
  });
  const a = groups[1]?.anchors[0],
    b = groups[2]?.anchors[0];
  if (!a || !b) throw Error("Missing split wing");
  expect(a[0]).toBeCloseTo(-3, 5);
  expect(a[2]).toBeCloseTo(1.2, 5);
  expect(a[1] - b[1]).toBeGreaterThan(0.14);
  expect(a[1] - b[1]).toBeLessThan(2 * 0.12 * (1 - (1 - 0.42) * 0.3));
}, 30000);
