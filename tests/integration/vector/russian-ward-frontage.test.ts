import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  type Page,
  type VectorMap,
} from "@scenurgy/generation-pack";
import {
  readPacket,
  packetBytes,
} from "../../../apps/client/generation/packet";

const boundary = [
  { x: -729, z: -603 },
  { x: 635, z: -680 },
  { x: 744, z: 619 },
  { x: -741, z: 672 },
];
type Use = "residential" | "mixed";

/** Collect installed mesh-bearing addresses, not offers. Roads may gain a
 * different entrance cut but not move or disappear when land use is edited. */
async function actual(
  seed: number,
  page: Page,
  landUse: Use,
  region: "american" | "russia" = "russia",
) {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed,
    context: {
      region,
      era: "modern",
      density: 0.84,
      centrality: 0.61,
      cost: 0.45,
      landUse,
    },
    features: [
      { id: "River-quarter", kind: "area", role: "city", points: boundary },
    ],
  };
  const result = await openVectorGeneration(map).page({ page, lod: 2 });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod: 2, epoch: 1, revision: 1 } as const;
  expect(
    packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp)),
  ).toBeLessThanOrEqual(LIMITS.pageBytes);
  const blocks = new Map<string, boolean>();
  const homes = result.instances.filter(
    (i) =>
      i.classId === "apartment" ||
      i.classId === "house" ||
      i.classId === "commercial",
  );
  for (const item of homes) {
    // Includes both plain owner addresses and multi-piece compounds.
    const key =
      /^\["streets","River-quarter","parcel",(-?\d+),(-?\d+),"([nesw])",\d+\]/.exec(
        item.id,
      );
    if (!key) continue;
    expect(item.meshes.some((m) => m.indices.length >= 3)).toBe(true);
    blocks.set(key[1] + "," + key[2], key[3] === "n" || key[3] === "s");
  }
  return {
    blocks,
    homes: homes.map((h) => [h.id, h.providerId, h.at, h.yaw]),
    roads: result.instances
      .filter((i) => i.classId === "road" || i.classId === "junction")
      .map((i) => [i.id, i.at, i.yaw]),
  };
}

it.each([
  { seed: 573, page: { x: -3, z: 1 } },
  { seed: 3168, page: { x: -2, z: 0 } },
])(
  "faces different real streets on the same road network when a ward changes use: $seed",
  async ({ seed, page }) => {
    const housing = await actual(seed, page, "residential"),
      mixed = await actual(seed, page, "mixed");
    expect(housing.roads.length).toBeGreaterThan(0);
    expect(housing.roads).toEqual(mixed.roads);
    const shared = [...housing.blocks].filter(([key]) => mixed.blocks.has(key));
    expect(shared.some(([key, axis]) => mixed.blocks.get(key) !== axis)).toBe(
      true,
    );
    expect(shared.some(([key, axis]) => mixed.blocks.get(key) === axis)).toBe(
      true,
    );
  },
  30000,
);

it("preserves American addresses when the Russian frontage policy is inapplicable", async () => {
  const page = { x: -3, z: 1 };
  const a = await actual(573, page, "residential", "american"),
    b = await actual(573, page, "mixed", "american");
  expect(a.homes.length).toBeGreaterThan(0);
  expect(a.homes).toEqual(b.homes);
  expect(a.roads).toEqual(b.roads);
}, 30000);
