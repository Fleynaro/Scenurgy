import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import type {
  Area,
  Context,
  Instance,
  VectorMap,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

export const largeFixtures = [
  {
    name: "River town",
    region: "russia",
    site: "Garden-grounds",
    road: "Main-boulevard",
    seed: 23041,
    x: -3,
    z: -1,
    polygon: [
      [-361.947419, -74.354019],
      [-222.087551, -68.091637],
      [-226.113369, 21.818278],
      [-365.973236, 15.555896],
    ],
  },
  {
    name: "American and Russian districts",
    region: "american",
    site: "Boardwalk-grounds",
    road: "Cross-town",
    seed: 30691,
    x: 2,
    z: 0,
    polygon: [
      [399.602369, 144.292974],
      [259.603288, 143.785731],
      [259.929373, 53.786322],
      [399.928454, 54.293565],
    ],
  },
] as const;
export type LargeCase = (typeof largeFixtures)[number];
export function largeEditorMap(
  f: LargeCase,
  mode: "required" | "optional" | "vacant" | "protect" = "required",
  override?: Context,
): VectorMap {
  const found = russiaWorldExamples.find((e) => e.name.endsWith("· " + f.name));
  assert.ok(found);
  const grounds: Area = {
    id: f.site,
    kind: "area",
    role: "district",
    priority: 2,
    points: f.polygon.map(([x, z]) => ({ x, z })),
    context: {
      landUse: "mixed",
      density: 0,
      parkPaths: mode === "vacant" ? 0 : 0.84,
      urbanDetail: 0.93,
      centrality: 0.43,
      urbanRelief: 0,
      ...override,
    },
    ...(mode === "required" && {
      required: [
        {
          id: "district-rides",
          classId: "amusement-court",
          params: { grounds: "district", carousel: true },
        },
      ],
    }),
  };
  return { ...found.map, features: [...found.map.features, grounds] };
}

import { it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  pageBounds,
  type XZ,
} from "@scenurgy/generation-pack";
import { boundsOf } from "../../../asset-packs/generation/core/geometry";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { touches } from "../../../asset-packs/generation/core/spatial";
import {
  prepareExcavations,
  surfaceFor,
  caveReservations,
} from "../../../asset-packs/generation/terrain";
import { coastalWater } from "../../../asset-packs/generation/terrain/coastal-water";
import {
  amusementOffers,
  optionalAmusement,
} from "../../../asset-packs/generation/urban/amusement/siting";
import { frontages } from "../../../asset-packs/generation/urban/frontage";
import {
  corners,
  hits,
  offset,
  relative,
} from "../../../asset-packs/generation/urban/metric";
import { streets } from "../../../asset-packs/generation/urban/network";
import { publicWay } from "../../../asset-packs/generation/urban/sidewalk";
import {
  packetBytes,
  readPacket,
} from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { venueStreetPiece } from "../../../asset-packs/generation/urban/venue-access";

function prepare(map: VectorMap) {
  const out = prepareMap(map);
  assert.deepEqual(out.issues, []);
  assert.ok(out.prepared);
  return out.prepared;
}

/** The two drawings use existing down-town roads and nearby homes, not a
 * stand-alone ride on a fabricated level plane. Inspect the real water field,
 * signed street mesh receiver, and cadastral rights before the asset exists. */
it("finds a broad native road bank and dry free grounds in both editor city forms", async () => {
  for (const f of largeFixtures) {
    const d = prepare(largeEditorMap(f));
    const need = d.obligations.find((o) => o.source === f.site);
    assert.ok(need);
    const offers = amusementOffers(d, need);
    assert.ok(
      offers.length >= 2 && offers.every((v) => v.grounds === "district"),
    );
    const before = prepare(largeEditorMap(f, "vacant"));
    const survey = prepareExcavations(before.map, before.featuresFor),
      optics = coastalWater(before.map);
    const common = {
      contextAt: before.contextAt,
      softDistricts: true as const,
      ...(before.landUseOverlap && { landUseOverlap: before.landUseOverlap }),
      ...(before.protectedLand && { protectedLand: before.protectedLand }),
    };
    const transitAt = (bounds: ReturnType<typeof boundsOf>) => {
      const map = before.featuresFor(bounds),
        surface = surfaceFor(map, survey, optics);
      return {
        bounds,
        map,
        surface,
        reservations: caveReservations(map, surface),
        ...common,
      };
    };
    const surveyAt = (p: XZ) => transitAt(pageBounds(owner(p)));
    let good = 0;
    for (const row of offers) {
      const mouth = row.approach;
      assert.ok(mouth);
      assert.equal(mouth.stadiumStreet?.id, f.road);
      const pivot = offset(mouth.at, mouth.yaw, 0, -(mouth.depth + 68) / 2);
      const ring = corners(pivot, mouth.yaw, 112, 68);
      const bounds = boundsOf(ring),
        survey = transitAt(bounds);
      const layout = {
        ...survey,
        lod: 2 as const,
        page: owner(pivot),
        resolve: async () => {
          throw Error("geometry requested in source survey");
        },
      };
      const plan = streets({ ...layout, surveyAt, transitAt }, survey.surface);
      if (!venueStreetPiece(mouth, plan.pieces)) continue;
      const bed = survey.surface.bearing(ring);
      assert.deepEqual(bed, { min: 5, max: 5 });
      assert.ok(ring.every((p) => survey.surface.waterAt(p) === undefined));
      if (plan.paved.some(({ run }) => hits(bounds, run))) continue;
      if (
        frontages(
          plan,
          publicWay(plan, layout, survey.surface).layout,
          survey.surface,
          true,
        ).some((p) => touches(p.bounds, bounds))
      )
        continue;
      good++;
    }
    assert.ok(
      good > 0,
      "No native vacancy next to a connected urban street: " + f.name,
    );
    const built = openVectorGeneration(largeEditorMap(f, "vacant"));
    const adjacent = [
      { x: f.x, z: f.z },
      { x: f.x - 1, z: f.z },
      { x: f.x, z: f.z + 1 },
      { x: f.x, z: f.z - 1 },
    ];
    let homes = 0;
    for (const page of adjacent) {
      const pageResult = await built.page({ page, lod: 2 });
      assert.deepEqual(pageResult.issues, []);
      homes += pageResult.instances.filter((r) =>
        ["apartment", "house"].includes(r.classId),
      ).length;
      assert.ok(
        !pageResult.instances.some(
          (r) => r.source === f.site && r.classId === "observation-wheel",
        ),
      );
    }
    assert.ok(
      homes >= 3,
      "This scenario must have unaffected native housing on adjoining pages",
    );
  }
}, 40_000);

it("uses affirmative open park context, a stable opportunity, and compact fallback only for optional plans", () => {
  const [russia, usa] = largeFixtures;
  const russian = prepare(largeEditorMap(russia, "optional"));
  const r = optionalAmusement(russian).find((o) => o.source === russia.site);
  assert.ok(r);
  const both = amusementOffers(russian, r);
  assert.equal(both[0]?.grounds, "district");
  assert.ok(both.some((o) => o.grounds === undefined));
  assert.deepEqual(
    optionalAmusement(prepare(largeEditorMap(russia, "vacant"))),
    [],
  );
  assert.deepEqual(
    optionalAmusement(prepare(largeEditorMap(usa, "optional"))),
    [],
  );
  const source = largeEditorMap(russia, "optional");
  const reversed = prepare({
    ...source,
    features: [...source.features].reverse(),
  });
  const same = optionalAmusement(reversed).find(
    (o) => o.source === russia.site,
  );
  assert.ok(same);
  assert.deepEqual(amusementOffers(reversed, same), both);
  const forest = largeEditorMap(russia, "required");
  const first = both[0]?.approach;
  assert.ok(first);
  const centre = offset(first.at, first.yaw, 0, -44);
  const request = {
    kind: "area",
    role: "context",
    id: "Retained-homes",
    priority: 9,
    points: corners(centre, first.yaw, 95, 0.45),
    context: { landUse: "residential" },
  } as const;
  const overlay: VectorMap = {
    ...forest,
    features: [...forest.features, request],
  };
  const blocked = prepare(overlay);
  const demand = blocked.obligations.find((o) => o.source === russia.site);
  assert.ok(demand);
  assert.deepEqual(
    amusementOffers(blocked, demand),
    [],
    "Explicit broad never silently becomes compact",
  );
  const optional = largeEditorMap(russia, "optional");
  const reserve = prepare({
    ...optional,
    features: [...optional.features, request],
  });
  const choice = optionalAmusement(reserve).find(
    (o) => o.source === russia.site,
  );
  assert.ok(choice);
  const remainder = amusementOffers(reserve, choice);
  assert.ok(
    remainder.length > 0 && remainder.every((o) => o.grounds === undefined),
    "Only the safe compact candidates remain",
  );
});

const kept = (i: Instance) =>
  ["road", "junction", "bridge", "interchange", "house", "apartment"].includes(
    i.classId,
  );
function digest(items: readonly Instance[]) {
  const h = createHash("sha256");
  for (const i of items.filter(kept).sort((a, b) => a.id.localeCompare(b.id))) {
    h.update(
      JSON.stringify([i.id, i.at, i.yaw, i.providerId, i.params, i.context]),
    );
    for (const m of i.meshes) {
      h.update(JSON.stringify([m.part, m.material, m.color, m.surfaces]));
      for (const a of [
        m.positions,
        m.indices,
        m.normals,
        m.flow,
        m.colors,
        m.courseWidth,
        m.entryCourses,
        m.courseProfile,
      ])
        if (a) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
    }
  }
  return h.digest("hex");
}

/** Compare physical extents, not the nominal district or the sum of
 * member anchors. An empty 100 m grassy rectangle cannot pass this gate. */
function programmeEnvelope(items: readonly Instance[], wheel: Instance) {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const i of items)
    for (const mesh of i.meshes)
      for (const index of mesh.indices) {
        const p = relative(
          wheel.at,
          wheel.yaw,
          offset(
            i.at,
            i.yaw,
            Number(mesh.positions[3 * index]),
            Number(mesh.positions[3 * index + 2]),
          ),
        );
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
      }
  return { width: maxX - minX, depth: maxZ - minZ };
}

/** Index all separately clipped native walkway plates and walk across every
 * shared edge. The structural graph excludes corner contacts and decorative
 * soil; a detached café deck or clipped path must never count as connected. */
function parkConnections(
  park: readonly Instance[],
  wheel: Instance,
  arrival: Instance,
  support: SurfaceGrid,
  lod: 0 | 1 | 2,
) {
  const paths = park
    .filter((i) => i.id.startsWith("court:") && i.classId === "public-paving")
    .map((i) => {
      const pos = relative(wheel.at, wheel.yaw, i.at),
        width = Number(i.params?.width),
        depth = Number(i.params?.depth);
      assert.ok(
        Number.isFinite(width + depth) &&
          width > 0 &&
          depth > 0 &&
          Math.abs(Math.sin(i.yaw - wheel.yaw)) < 0.0001,
        i.id,
      );
      return {
        id: i.id,
        x0: pos.x - width / 2,
        x1: pos.x + width / 2,
        z0: pos.z - depth / 2,
        z1: pos.z + depth / 2,
      };
    });
  type Path = (typeof paths)[number];
  const graph = new Map(paths.map((p) => [p.id, [] as string[]]));
  let seams = 0;
  function witness(
    a: Path,
    b: Path,
    axis: "x" | "z",
    edge: number,
    lo: number,
    hi: number,
  ) {
    if (hi - lo <= 0.7) return;
    for (const f of [0.22, 0.5, 0.78]) {
      const along = lo + (hi - lo) * f;
      let prev: number | undefined;
      for (let j = 0; j <= 20; j++) {
        const cross = edge - 0.25 + j * 0.025;
        const point =
          axis === "x"
            ? offset(wheel.at, wheel.yaw, cross, along)
            : offset(wheel.at, wheel.yaw, along, cross);
        const read = support.sample(point.x, point.z, 5.05);
        assert.ok(
          read?.kind === "walk",
          JSON.stringify({ a: a.id, b: b.id, axis, lod, point, read }),
        );
        if (prev !== undefined)
          assert.ok(
            Math.abs(read.y - prev) <= 0.018,
            JSON.stringify({ a: a.id, b: b.id, axis, lod, point, read, prev }),
          );
        prev = read.y;
      }
    }
    graph.get(a.id)?.push(b.id);
    graph.get(b.id)?.push(a.id);
    seams++;
  }
  for (let i = 0; i < paths.length; i++) {
    const a = paths[i];
    if (!a) continue;
    for (const b of paths.slice(i + 1)) {
      const z0 = Math.max(a.z0, b.z0),
        z1 = Math.min(a.z1, b.z1),
        x0 = Math.max(a.x0, b.x0),
        x1 = Math.min(a.x1, b.x1);
      if (Math.abs(a.x1 - b.x0) < 0.002)
        witness(a, b, "x", (a.x1 + b.x0) / 2, z0, z1);
      if (Math.abs(b.x1 - a.x0) < 0.002)
        witness(a, b, "x", (b.x1 + a.x0) / 2, z0, z1);
      if (Math.abs(a.z1 - b.z0) < 0.002)
        witness(a, b, "z", (a.z1 + b.z0) / 2, x0, x1);
      if (Math.abs(b.z1 - a.z0) < 0.002)
        witness(a, b, "z", (b.z1 + a.z0) / 2, x0, x1);
    }
  }
  const visited = new Set<string>(),
    queue = [arrival.id];
  while (queue.length) {
    const q = queue.pop();
    if (!q || visited.has(q)) continue;
    visited.add(q);
    queue.push(...(graph.get(q) ?? []));
  }
  const unreachable = paths.filter((p) => !visited.has(p.id)).map((p) => p.id);
  assert.deepEqual(unreachable, []);
  assert.ok(seams >= 9);
  return seams;
}

it("emits both full-height public programmes at the same native road and owner across detail tiers", async () => {
  for (const f of largeFixtures) {
    const page = { x: f.x, z: f.z },
      mode = f.region === "russia" ? "optional" : "required";
    const active = openVectorGeneration(largeEditorMap(f, mode)),
      vacancy = openVectorGeneration(largeEditorMap(f, "vacant"));
    let signature: string | undefined;
    for (const lod of [2, 1, 0] as const) {
      const result = await active.page({ page, lod });
      assert.deepEqual(result.issues, []);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const bytes = packetBytes(
        readPacket({ result, stamp, elapsedMs: 0 }, stamp),
      );
      assert.ok(bytes <= LIMITS.pageBytes);
      const previous = await vacancy.page({ page, lod });
      assert.deepEqual(previous.issues, []);
      assert.equal(digest(result.instances), digest(previous.instances));
      const park = result.instances.filter((i) => i.source === f.site);
      const match = (k: string) =>
        park.find((i) => i.id.startsWith("court:" + k + ":"));
      const wheel = match("wheel"),
        carousel = match("carousel"),
        cafe = match("park-cafe");
      const focal = match("park-quiet-focus"),
        family = match("park-family-active"),
        arrival = match("park-arrival");
      const gate = park.find((i) => i.params?.amusementApproach === true);
      assert.ok(
        wheel &&
          carousel &&
          cafe &&
          focal &&
          family &&
          arrival &&
          gate &&
          park.length >= 32,
      );
      assert.equal(
        park.filter((i) => i.classId === "observation-wheel").length,
        1,
      );
      assert.equal(
        family.classId,
        f.region === "russia" ? "play-slide" : "climbing-frame",
      );
      assert.equal(
        focal.classId,
        f.region === "russia" ? "pergola" : "fountain",
      );
      assert.ok(match("park-concourse-food") && match("park-concourse-play"));
      assert.ok(park.filter((i) => i.classId === "park-table").length >= 2);
      assert.ok(
        Math.hypot(cafe.at.x - family.at.x, cafe.at.z - family.at.z) >= 46,
      );
      const size = programmeEnvelope(park, wheel);
      assert.ok(size.width >= 68 && size.depth >= 41, JSON.stringify(size));
      const stampPlan = JSON.stringify(park.map((i) => [i.id, i.at, i.yaw]));
      if (signature) assert.equal(stampPlan, signature);
      else signature = stampPlan;

      const half = Number(gate.params?.depth) / 2;
      const facing = offset(gate.at, gate.yaw, 0, half + 0.42);
      const receiver = owner(facing);
      const host =
        receiver.x === page.x && receiver.z === page.z
          ? result
          : await active.page({ page: receiver, lod });
      assert.deepEqual(host.issues, []);
      const street = host.instances.filter(
        (i) => i.classId === "road" && i.source === f.road,
      );
      assert.ok(street.length);
      const area = boundsOf([
        pageBounds(page).min,
        pageBounds(page).max,
        pageBounds(receiver).min,
        pageBounds(receiver).max,
        ...park.map((i) => i.at),
      ]);
      // Drive's foreground index is square. A one-column/two-row union is
      // not a valid grid and would discard the opposite owner's approach.
      const count =
        Math.ceil(
          Math.max(area.max.x - area.min.x, area.max.z - area.min.z) / 8,
        ) * 8;
      const support = new SurfaceGrid({
        min: area.min,
        max: { x: area.min.x + count, z: area.min.z + count },
      });
      for (const i of [
        ...street,
        ...park.filter((k) => k.classId === "public-paving"),
      ])
        for (const mesh of i.meshes)
          for (const _ of support.add(i, mesh)) {
            /* real triangle bearings */
          }
      for (const x of [-0.9, 0, 0.9]) {
        let last = 0;
        for (let j = 0; j <= 150; j++) {
          const sample = offset(
            gate.at,
            gate.yaw,
            x,
            -half - 0.15 + ((2 * half + 0.36) * j) / 150,
          );
          const p = support.sample(sample.x, sample.z);
          assert.ok(
            p?.kind === "walk",
            JSON.stringify({ f: f.region, lod, x, j, sample, p }),
          );
          if (j) assert.ok(Math.abs(p.y - last) < 0.007);
          last = p.y;
        }
      }
      const seams = parkConnections(park, wheel, arrival, support, lod);
      if (host !== result) {
        const neighborBefore = await vacancy.page({ page: receiver, lod });
        assert.deepEqual(neighborBefore.issues, []);
        assert.equal(digest(host.instances), digest(neighborBefore.instances));
        assert.ok(
          host.dependencies.some((p) => p.x === page.x && p.z === page.z),
        );
      }
      console.log(
        "NATIVE_BROAD_PARK",
        JSON.stringify({
          region: f.region,
          seed: f.seed,
          mode,
          lod,
          page,
          receiver,
          bytes,
          members: park.length,
          seams,
          ...size,
          wheel: wheel.at,
          gate: gate.at,
        }),
      );
    }
  }
}, 95_000);

it("does not displace a native signed street that actually crosses the broad grounds", async () => {
  const f = largeFixtures[1];
  const map = largeEditorMap(f, "required");
  const cutId = "Retained-cross-drive";
  const withDrive: VectorMap = {
    ...map,
    features: [
      ...map.features,
      {
        id: cutId,
        kind: "line",
        role: "road",
        width: 8.8,
        points: [
          { x: 264, z: 108 },
          { x: 396, z: 108 },
        ],
      },
    ],
  };
  const result = await openVectorGeneration(withDrive).page({
    page: { x: f.x, z: f.z },
    lod: 2,
  });
  assert.ok(
    result.instances.some((i) => i.source === cutId && i.classId === "road"),
  );
  assert.ok(!result.instances.some((i) => i.source === f.site));
  assert.ok(result.issues.some((issue) => issue.source === f.site));
});
