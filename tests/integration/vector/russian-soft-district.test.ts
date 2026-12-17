import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import assert from "node:assert/strict";
import { test } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Area,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- read the exact unbuilt cell decisions without resolving assets.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import {
  caveReservations,
  surfaceFor,
} from "@scenurgy/generation-pack/terrain";
import { frontages, streets } from "@scenurgy/generation-pack/urban";

const p = (x: number, z: number): XZ => ({ x, z });
const ring = (x: number, z: number, e: number, n: number) => [
  p(x, z),
  p(e, z),
  p(e, n),
  p(x, n),
];
function city(
  seed: number,
  cost: number,
  additional: readonly Area[] = [],
): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: {
      era: "modern",
      region: "russia",
      density: 0.71,
      urbanRelief: 0,
      cost,
    },
    features: [
      {
        kind: "area",
        role: "city",
        id: "Signed-city",
        points: ring(-462, -440, 470, 455),
      },
      ...additional,
    ],
  };
}

function census(draw: VectorMap, backwards = false) {
  const { prepared, issues } = prepareMap(draw);
  assert(prepared && issues.length === 0);
  const scope = {
    contextAt: prepared.contextAt,
    ...(prepared.landUseOverlap && { landUseOverlap: prepared.landUseOverlap }),
    ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
    ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
  };
  function site(at: XZ) {
    const page = owner(at),
      map = prepared!.forPage(page),
      surface = surfaceFor(map),
      bounds = pageBounds(page);
    return {
      ...scope,
      map,
      surface,
      bounds,
      reservations: caveReservations(map, surface),
    };
  }
  const axes = [-3, -2, -1, 0, 1, 2],
    pages = axes.flatMap((x) => axes.map((z) => p(x, z)));
  const leases = new Map<string, string>();
  for (const page of backwards ? pages.reverse() : pages) {
    const src = site(p((page.x + 0.5) * 128, (page.z + 0.5) * 128));
    const input = {
      ...src,
      page,
      lod: 1 as const,
      softDistricts: true as const,
      surveyAt: site,
      resolve: async () => {
        throw new Error("Unbuilt policy must not resolve a building");
      },
    };
    for (const lot of frontages(
      streets(input, src.surface),
      input,
      src.surface,
    )) {
      const org = owner(lot.at);
      if (org.x === page.x && org.z === page.z)
        leases.set(lot.id, lot.districtBias ?? "none");
    }
  }
  return [...leases.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
test("draws coherent seeded preferences without requiring any district type", () => {
  const north = census(city(39, 0.12));
  assert.deepEqual(north, census(city(39, 0.93), true));
  const types = new Set(north.map(([, profile]) => profile));
  assert(types.has("work") && types.has("none"));
  const dryCity = census(city(138, 0.12));
  assert(!dryCity.some(([, profile]) => profile === "work"));
  assert(dryCity.some(([, profile]) => profile === "private"));
  assert.notDeepEqual(north, dryCity);
});
function proof(
  items: Awaited<ReturnType<ReturnType<typeof openVectorGeneration>["page"]>>,
) {
  assert.deepEqual(items.issues, []);
  return {
    industry: items.instances
      .filter((i) => i.id.includes(":compact-workyard:"))
      .map((i) => ({
        id: i.id,
        at: i.at,
        yaw: i.yaw,
        kind: i.classId,
        purpose: i.params?.purpose,
        landUse: i.context?.landUse,
        gate: i.meshes.some((m) =>
          m.surfaces?.some(
            (s) => s.part.endsWith(".entry.jambA") && s.indexCount > 0,
          ),
        ),
      })),
    roads: items.instances
      .filter((i) => i.classId === "road" || i.classId === "junction")
      .map((i) => [i.id, i.at, i.yaw]),
    homes: items.instances.filter(
      (i) => i.classId === "house" || i.classId === "apartment",
    ).length,
  };
}
test("fits real independent light works on two native owners only where the drawing permits", async () => {
  const seed = 39,
    west = p(-2, -3),
    east = p(-2, -2);
  const fixture = city(seed, 0.37);
  const world = openVectorGeneration(fixture);
  const read = (host: typeof world, page: XZ, lod: 1 | 2) =>
    host
      .page({
        page,
        lod,
        crop: { min: p(-255, page.z * 128), max: p(-128, (page.z + 1) * 128) },
      })
      .then(proof);
  const a = await read(world, west, 1),
    b = await read(world, east, 1);
  assert(a.industry.some((i) => i.purpose === "warehouse" && i.gate));
  assert(a.industry.some((i) => i.purpose === "workshop" && i.gate));
  assert(b.industry.some((i) => i.purpose === "warehouse" && i.gate));
  assert([...a.industry, ...b.industry].every((i) => i.landUse === undefined));
  assert(a.homes > 0 && b.homes > 0);
  const reversed = openVectorGeneration(fixture);
  assert.deepEqual((await read(reversed, east, 2)).industry, b.industry);
  assert.deepEqual((await read(reversed, west, 2)).industry, a.industry);
  const legacy = await read(
    openVectorGeneration(fixture, { softDistricts: false }),
    west,
    1,
  );
  assert.deepEqual(legacy.roads, a.roads);
  assert.equal(legacy.industry.length, 0);
  const painted = city(seed, 0.37, [
    {
      kind: "area",
      role: "context",
      id: "Residential-again",
      priority: 10,
      points: ring(-248, -341, -154, -239),
      context: { landUse: "residential" },
    },
  ]);
  const protectedResult = await read(
    openVectorGeneration(painted, { softDistricts: true }),
    west,
    1,
  );
  assert.equal(protectedResult.industry.length, 0);
  assert(protectedResult.homes >= a.homes);
}, 30_000);

test("leaves a legacy macro-generated city's native packet unmodified", async () => {
  const example = russiaWorldExamples.find(
    (x) => x.name === "Russian city · Seeded market town",
  );
  assert(example);
  const job = { page: p(1, 0), lod: 1 as const };
  const baseline = await openVectorGeneration(example.map, {
    softDistricts: false,
  }).page(job);
  const active = await openVectorGeneration(example.map).page(job);
  assert.deepEqual(baseline.issues, []);
  assert.deepEqual(active, baseline);
}, 30_000);
