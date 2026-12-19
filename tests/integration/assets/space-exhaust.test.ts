import { expect, it } from "vitest";
import { buildFlight, flightProfiles } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet } from "../../../apps/client/games/space/fleet";

// Number of sampled patches, not an engine inventory. Slits and the curved
// ribbon need several points to keep their light attached across their span.
const coverage = new Map([
  ["droid-tri-fighter", 3],
  ["x-wing", 4],
  ["a-wing", 6],
  ["lambda", 20],
  ["lambda-remake", 20], // Four wide shallow apertures, sampled in five patches each.
  ["slave-i", 7],
  ["millennium-falcon", 20],
  ["hmp-droid-gunship", 16],
  ["cr90", 11],
  ["mc80", 9],
  ["mc75", 4],
  ["ef76-nebulon-b", 7],
  ["venator", 8],
  ["star-destroyer", 3],
  ["invisible-hand", 3],
  ["acclamator", 4],
  ["munificent", 5],
  ["lucrehulk", 3],
  ["arclight-cruiser", 5],
  ["vulture-droid", 2],
  ["naboo-royal-starship", 2],
]);
it.each(flightProfiles)(
  "samples the actual engine circuits on $id",
  async ({ id }) => {
    const { exhausts, engines, center, half } = await buildFlight(id);
    expect(exhausts).toHaveLength(coverage.get(id) ?? 2);
    expect(engines.length === 0).toBe(exhausts.length === 0);
    expect(new Set(exhausts.map((e) => e.position.join(","))).size).toBe(exhausts.length);
    for (const { position, direction, radius, rgb } of exhausts) {
      for (const k of [0, 1, 2] as const)
        expect(Math.abs(position[k] - center[k])).toBeLessThanOrEqual(half[k] + 0.0001);
      expect(radius).toBeGreaterThan(0);
      expect(Math.hypot(...direction)).toBeCloseTo(1, 5);
      expect(direction[2]).toBeLessThan(-0.5);
      if (id === "x-wing") {
        expect(radius).toBeCloseTo(0.238, 3);
        expect(rgb).toBe(0xff637e);
        expect(position[2]).toBeCloseTo(-6.246, 2);
      }
      if (id === "millennium-falcon") {
        expect(position[0] * direction[0]).toBeGreaterThan(0);
        expect(position[1]).toBeCloseTo(0, 4);
      }
      if (id === "invisible-hand") expect(rgb).toBe(0xf08421);
      if (id === "venator") expect(rgb).toBe(0x50b6ea);
    }
  },
  30000,
);

it("uses the current wing pose and hot tint for the player and other mounts across the worker boundary", async () => {
  const pilot = {
    model: "star-wars/x-wing",
    values: { opening: 0, exhaust: 0, glowColor: 0xff9300 },
  };
  const { ships } = await buildFleet({
    pilot,
    contacts: [pilot],
    quality: "eco",
    materials: "eco",
    seed: 0,
  });
  const patches = structuredClone(ships[0]?.exhausts);
  expect(patches).toHaveLength(4);
  expect(ships[1]?.exhausts).toHaveLength(4);
  expect(ships[1]?.engines[0]?.initial).toBe(0);
  expect(ships[0]?.engines[0]?.initial).toBe(0);
  for (const patch of patches ?? []) {
    expect(patch.rgb).toBe(0xff9300);
    expect(Math.abs(patch.position[1] - 2.9)).toBeLessThan(0.8);
  }
}, 30000);

it("follows rotated installations and a variable row with a single semantic owner", async () => {
  const parked = await buildFlight("slave-i", { values: { gear: true } });
  expect(parked.exhausts).toHaveLength(7);
  for (const e of parked.exhausts) expect(e.direction).toEqual([0, -1, 0]);
  for (const engineCount of [3, 7]) {
    const row = await buildFlight("arclight-cruiser", { values: { engineCount, beam: 80 } });
    expect(row.exhausts).toHaveLength(engineCount);
  }
}, 30000);

it.each(["vulture-droid", "naboo-royal-starship"])(
  "keeps $0 paired aft optical geometry separate from live sensors across detail",
  async (id) => {
    const byLod = await Promise.all((["near", "mid", "far"] as const).map((lod) => buildFlight(id, { lod })));
    expect(byLod[0]?.model.meshes.length).toBeGreaterThan(0);
    for (const { exhausts, engines, model } of byLod) {
      expect(exhausts).toHaveLength(2);
      expect(engines).toHaveLength(1);
      const ids = engines[0]?.parts;
      expect(ids).toHaveLength(2);
      for (const e of exhausts) {
        expect(e.direction).toEqual([0, 0, -1]);
        expect(e.position[2]).toBeLessThan(0);
      }
      for (const id of ids ?? [])
        expect(model.meshes.some((m) => m.surfaces?.some((q) => q.part === id))).toBe(true);
    }
    const plane = byLod.map(({ exhausts }) => exhausts[0]?.position[2] ?? NaN);
    expect(Math.max(...plane) - Math.min(...plane)).toBeLessThan(0.001);
  },
  30000,
);
