import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  type Instance,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import {
  packetBytes,
  readPacket,
} from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { groveDestinationLayout } from "../../../asset-packs/generation/urban/grove-destination";
import { segmentDistance } from "../../../asset-packs/generation/core";
import { offset } from "../../../asset-packs/generation/urban/metric";

const findWalk = (rows: readonly Instance[]) =>
  rows.filter((i) => i.params?.layout === groveDestinationLayout);
const changed = (a: readonly Instance[], b: readonly Instance[]) => {
  const h = (rows: readonly Instance[]) => {
    const hash = createHash("sha256");
    for (const i of rows) {
      hash.update(
        JSON.stringify([i.id, i.at, i.yaw, i.classId, i.providerId, i.params]),
      );
      for (const m of i.meshes) {
        hash.update(JSON.stringify([m.part, m.material, m.color, m.surfaces]));
        for (const buffer of [m.positions, m.indices, m.normals])
          if (buffer)
            hash.update(
              Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength),
            );
      }
    }
    return hash.digest("hex");
  };
  const retained = (i: Instance) =>
    !["grass", "bench"].includes(i.classId) &&
    i.params?.layout !== groveDestinationLayout;
  assert.equal(
    h(a.filter(retained)),
    h(b.filter(retained)),
    "Native roads, parcels, trees and non-grass stock unchanged",
  );
  assert.ok(
    !b.some((i) => i.params?.layout === "street-grove-pocket"),
    "The rejected U is never built",
  );
};
function present<T>(
  x: T | undefined,
  problem = "Missing native occurrence",
): T {
  assert.notEqual(x, undefined, problem);
  return x as T;
}
const at = (x: number, z: number) => ({ x, z });
const square = (x: number, z: number, u: number, v: number) => [
  at(x, z),
  at(u, z),
  at(u, v),
  at(x, v),
];
const riverTown = present(
  russiaWorldExamples.find(
    (e) => e.map.seed === 23041 && !e.map.context?.winter,
  )?.map,
);
const crescent = (width = 6.7, seed = 273): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: {
    era: "modern",
    region: "russia",
    density: 0.28,
    urbanDetail: 0.82,
    urbanSpread: 0,
    cost: 0.37,
  },
  features: [
    {
      id: "Workshop-town",
      kind: "area",
      role: "city",
      points: square(-139, -280, 272, 155),
    },
    {
      id: "Orchard-district",
      kind: "area",
      role: "district",
      points: square(8, 4, 126, 126),
      context: { density: 0.27, cost: 0.42, centrality: 0.12 },
    },
    {
      id: "Creek-bank",
      kind: "line",
      role: "road",
      width: 12.4,
      points: [at(-44, 28), at(21, 27), at(113, 28), at(270, 30)],
    },
    {
      id: "Side-arc",
      kind: "line",
      role: "road",
      width,
      points: [at(21, 27), at(26, 68), at(54, 91), at(97, 73), at(113, 28)],
    },
  ],
});
const broadMill = (seed: number): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: {
    era: "modern",
    region: "russia",
    density: 0.27,
    urbanDetail: 0.88,
    urbanSpread: 0,
    cost: 0.44,
    plantCover: 0.85,
  },
  features: [
    {
      id: "Mill-village",
      kind: "area",
      role: "city",
      points: square(-61, -132, 210, 230),
    },
    {
      id: "Reservoir-side",
      kind: "area",
      role: "district",
      points: square(8, 4, 126, 126),
      context: { density: 0.22, cost: 0.39, centrality: 0.14 },
    },
    {
      id: "Mill-collector",
      kind: "line",
      role: "road",
      width: 12.3,
      points: [at(-70, 22), at(9, 20), at(118, 17), at(205, 16)],
    },
    {
      id: "Orchard-lane",
      kind: "line",
      role: "road",
      width: 7.1,
      points: [
        at(9, 20),
        at(17, 67),
        at(51, 103),
        at(89, 96),
        at(123, 52),
        at(118, 17),
      ],
    },
  ],
});
const centreOwner = { x: 0, z: 0 },
  eastBankOwner = { x: -2, z: -2 };
/** The fixture table speaks the full supported rest-shape vocabulary; this
 * keeps its topology assertions reusable for every signed shape. */
type GroveCase = readonly [
  name: string, map: VectorMap, page: typeof centreOwner, bank: string,
  purpose: "seat" | "through", seats: number,
  shape: "shoulder" | "glade" | "sibling-pockets" | "woodland-rooms" | undefined,
];
const modes: readonly GroveCase[] = [
  [
    "River Town six seats and a cross-facing terminal gathering",
    riverTown,
    eastBankOwner,
    "Station-street",
    "seat",
    6,
    "woodland-rooms",
  ],
  [
    "Independent Mill drawing's five occupied seats",
    broadMill(47),
    centreOwner,
    "Mill-collector",
    "seat",
    5,
    "woodland-rooms",
  ],
  [
    "Rotated independent shortcut",
    crescent(10.4),
    centreOwner,
    "Creek-bank",
    "through",
    0,
    undefined,
  ],
  [
    "Narrow side kerb, paired off-path seats",
    crescent(),
    centreOwner,
    "Creek-bank",
    "seat",
    2,
    "shoulder",
  ],
  [
    "An independently fitted three-seat glade",
    crescent(6.7, 19),
    centreOwner,
    "Creek-bank",
    "seat",
    3,
    "glade",
  ],
] as const;

for (const [name, map, page, bank, purpose, count, shape] of modes)
  it(
    name + " preserves existing uses and installs a real walking destination",
    async () => {
      const open = openVectorGeneration(map),
        original = openVectorGeneration(map, { groveDestinations: false });
      let previous: Instance | undefined;
      const sizes: number[] = [];
      for (const lod of [0, 1, 2] as const) {
        const [base, after] = await Promise.all([
          original.page({ page, lod }),
          open.page({ page, lod }),
        ]);
        assert.deepEqual(base.issues, []);
        assert.deepEqual(after.issues, []);
        assert.equal(findWalk(base.instances).length, 0);
        changed(base.instances, after.instances);
        const walk = present(findWalk(after.instances)[0]);
        assert.equal(findWalk(after.instances).length, 1);
        assert.deepEqual(owner(walk.at), page);
        assert.equal(walk.classId, "public-paving");
        assert.equal(walk.params?.purpose, purpose);
        assert.equal(walk.params?.width, 1.82);
        if (previous)
          assert.deepEqual(
            walk,
            previous,
            "Physical ribbon and ports do not move with LOD",
          );
        previous = walk;
        const first = present(
          base.instances.find((i) => i.id === walk.params?.receiver),
        );
        const target = present(
          after.instances.find((i) => i.id === walk.params?.destination),
        );
        assert.equal(first.source, bank);
        const stock = [first, ...(purpose === "through" ? [target] : [])];
        const namedSeats = after.instances.filter(
          (i) => i.classId === "bench" && i.id.startsWith(walk.id + ":"),
        );
        assert.equal(
          namedSeats.length,
          count,
          "Do not force a fixed furniture count",
        );
        assert.equal(walk.params?.restShape, shape);
        const beforeGrid = new SurfaceGrid(after.bounds),
          afterGrid = new SurfaceGrid(after.bounds);
        for (const native of stock)
          for (const m of native.meshes) {
            Array.from(beforeGrid.add(native, m));
            Array.from(afterGrid.add(native, m));
          }
        const mesh = present(walk.meshes[0]);
        assert.equal(walk.meshes.length, 1);
        assert.equal(mesh.material, "grove-gravel");
        assert.equal(
          mesh.indices.length,
          (shape === "woodland-rooms" ? (map === riverTown ? 324 : 336) : 192) *
            3,
        );
        assert.equal(mesh.surfaces?.[0]?.indexCount, mesh.indices.length);
        Array.from(afterGrid.add(walk, mesh));
        assert.deepEqual(
          afterGrid.lanes,
          beforeGrid.lanes,
          "Walk cannot affect a drivable cell",
        );
        const pos = mesh.positions,
          stations: XZ[] = [],
          cutWidths: number[] = [];
        for (let i = 0; i < pos.length; i += 18) {
          cutWidths.push(
            Math.hypot(pos[i + 3]! - pos[i]!, pos[i + 5]! - pos[i + 2]!),
          );
          for (const t of [0.05, 0.5, 0.95]) {
            const x = walk.at.x + pos[i]! * (1 - t) + pos[i + 3]! * t;
            const z = walk.at.z + pos[i + 2]! * (1 - t) + pos[i + 5]! * t;
            const y = walk.at.y + pos[i + 1]!;
            const sample = afterGrid.sample(x, z, y);
            assert.equal(sample?.kind, "walk");
            assert.ok(Math.abs((sample?.y ?? 0) - y) < 0.002);
            const native = beforeGrid.sample(x, z, y);
            if (i === 0 || (i === pos.length - 18 && purpose === "through")) {
              assert.equal(
                native?.kind,
                "walk",
                "A usable original sidewalk, not asphalt or a paint line",
              );
              assert.ok(Math.abs((native?.y ?? 0) - y) < 0.002);
            } else if (i >= 5 * 18 && i < pos.length - 5 * 18)
              assert.equal(
                native,
                undefined,
                "Interior is not a motor corridor",
              );
            if (t === 0.5) stations.push({ x, z });
          }
        }
        if (purpose === "through") {
          assert.equal(target.classId, "road");
          assert.equal(target.source, "Side-arc");
          assert.notEqual(target.source, first.source);
          assert.notEqual(target.id, first.id);
        } else {
          assert.equal(target.classId, "bench");
          assert.ok(target.id.endsWith(":rest"));
          assert.equal(target.params?.places, 3);
          const namedBank = present(
            map.features.find((f) => f.kind === "line" && f.id === bank),
          );
          if (namedBank.kind !== "line")
            throw Error("Expected a bank centreline");
          const distances = stations.map((p) =>
            Math.min(
              ...namedBank.points
                .slice(1)
                .map((q, i) => segmentDistance(p, namedBank.points[i]!, q)),
            ),
          );
          assert.ok(
            distances.at(-1)! - distances[0]! >= 11,
            "This goes into the green, never back to the entrance curb",
          );
          assert.ok(
            distances.slice(1).every((d, i) => d + 0.15 >= distances[i]!),
            "No hidden U turn towards the same curb",
          );
          const shade = present(
            base.instances.find((i) => i.id === walk.params?.shade),
          );
          assert.equal(shade.classId, "tree");
          const radius = Number(shade.params?.radius);
          assert.ok(
            Math.hypot(target.at.x - shade.at.x, target.at.z - shade.at.z) <=
              radius,
            "Real bench occupies its retained crown",
          );
          let passes = 0;
          for (let n = 1; n < cutWidths.length; n++)
            if (cutWidths[n]! > 2.3 && cutWidths[n - 1]! <= 2.3) ++passes;
          if (shape === "sibling-pockets") {
            assert.equal(
              passes,
              2,
              "A plain-width neck separates both occupied widened rest spaces",
            );
            const mate = present(namedSeats.find((n) => n.id !== target.id));
            assert.ok(
              Math.hypot(mate.at.x - target.at.x, mate.at.z - target.at.z) >
                6.2,
            );
            assert.ok(
              base.instances.some(
                (i) =>
                  i.id !== shade.id &&
                  i.classId === "tree" &&
                  Number(i.params?.radius) >= 3.2 &&
                  Math.hypot(mate.at.x - i.at.x, mate.at.z - i.at.z) <
                    Number(i.params?.radius),
              ),
              "Separate rest uses another retained crown",
            );
          }

          if (shape === "woodland-rooms") {
            assert.ok(
              passes >= 3,
              "Keep distinct occupied clearings, not a full-width court",
            );
            assert.ok(Number(walk.params?.pockets) >= 3);
            assert.ok(
              distances.at(-1)! - distances[0]! >= 27,
              "Use deeper retained woodland, not the edge alone",
            );
            assert.ok(
              namedSeats.some((a) =>
                namedSeats.some((b) => Math.cos(a.yaw - b.yaw) < 0.89),
              ),
              "At least two actual facing directions",
            );
            const crownIds = new Set(
              base.instances
                .filter(
                  (i) =>
                    i.classId === "tree" &&
                    Number(i.params?.radius) >= 3.2 &&
                    namedSeats.some(
                      (seat) =>
                        Math.hypot(seat.at.x - i.at.x, seat.at.z - i.at.z) <
                        Number(i.params?.radius),
                    ),
                )
                .map((i) => i.id),
            );

            assert.ok(
              crownIds.size >= 3,
              "Whole grove, not repeatedly seating around a single crown",
            );
            assert.ok(
              Number(walk.params?.gatherings) >= 1,
              "The large owner has an actual grouped rest",
            );
            const looks = (a: Instance, b: Instance) => {
              const dx = b.at.x - a.at.x,
                dz = b.at.z - a.at.z,
                range = Math.hypot(dx, dz);
              return (
                range >= 2.72 &&
                range <= 3.42 &&
                (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / range > 0.8
              );
            };
            const pair = present(
              namedSeats.flatMap((a) =>
                namedSeats
                  .filter((b) => a !== b && looks(a, b) && looks(b, a))
                  .map((b) => [a, b] as const),
              )[0],
              "A genuine group faces across its actual turning space, not a same-facing row",
            );
            const px = (pair[0].at.x + pair[1].at.x) / 2,
              pz = (pair[0].at.z + pair[1].at.z) / 2;
            for (let k = 0; k < 16; k++) {
              const w = offset({ x: px, z: pz }, (Math.PI * k) / 8, 0, 0.78);
              const touch = afterGrid.sample(w.x, w.z, 5.07);
              assert.equal(touch?.kind, "walk");
              assert.ok(Math.abs((touch?.y ?? 0) - 5.07) < 0.0035);
            }
          }
          const metro = stations
            .slice(1)
            .reduce(
              (a, p, i) =>
                a + Math.hypot(p.x - stations[i]!.x, p.z - stations[i]!.z),
              0,
            );
          const area = stations
            .slice(1)
            .reduce(
              (a, p, i) =>
                a +
                (Math.hypot(p.x - stations[i]!.x, p.z - stations[i]!.z) *
                  (cutWidths[i]! + cutWidths[i + 1]!)) /
                  2,
              0,
            );
          assert.ok(
            area - metro * 1.82 < (shape === "woodland-rooms" ? 33 : 23),
            "Do not flatten a park to fit stock",
          );
          for (const [idx, seat] of namedSeats.entries()) {
            assert.ok(
              base.instances.some(
                (i) =>
                  i.classId === "tree" &&
                  Number(i.params?.radius) >= 3.2 &&
                  Math.hypot(seat.at.x - i.at.x, seat.at.z - i.at.z) <
                    Number(i.params?.radius),
              ),
              "Every seat needs an actual crown",
            );
            for (const other of namedSeats.slice(idx + 1)) {
              assert.ok(
                Math.hypot(seat.at.x - other.at.x, seat.at.z - other.at.z) >
                  2.79,
                "Separate useful footprints",
              );
              if (shape !== "woodland-rooms")
                assert.ok(
                  Math.abs(Math.sin(seat.yaw - other.yaw)) > 0.32,
                  "Avoid a cloned row of benches",
                );
              assert.equal(
                seat.meshes[0]?.positions.buffer,
                other.meshes[0]?.positions.buffer,
                "Same geometry storage, separate poses",
              );
            }
            const feetY = Math.min(
              ...seat.meshes.flatMap((m) =>
                Array.from(m.positions).filter((_x, i) => i % 3 === 1),
              ),
            );
            let feet = 0;
            for (const m of seat.meshes)
              for (let j = 0; j < m.positions.length; j += 3) {
                if (m.positions[j + 1]! > feetY + 0.002) continue;
                const p = offset(
                  seat.at,
                  seat.yaw,
                  m.positions[j]!,
                  m.positions[j + 2]!,
                );
                const y = seat.at.y + feetY;
                const contact = afterGrid.sample(p.x, p.z, y);
                assert.equal(
                  contact?.kind,
                  "walk",
                  "Each seat foot bears on the actual path extension",
                );
                assert.ok(
                  Math.abs((contact?.y ?? 0) - y) < 0.0035,
                  "No seat is floating",
                );
                ++feet;
              }
            assert.ok(feet >= 4);
          }
          sizes.push(
            target.meshes.reduce((n, m) => n + m.indices.length / 3, 0),
          );
        }
        const stamp = { page, lod, epoch: 1, revision: 1 };
        const size = (result: typeof after) =>
          packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
        const total = size(after),
          delta = total - size(base);
        assert.ok(total < LIMITS.pageBytes);
        assert.ok(
          delta < (purpose === "through" ? 9400 : 81_000),
          "Keep the public addition cheap",
        );
        if (process.env.GROVE_RECEIPT === "1")
          console.log(
            JSON.stringify({
              name,
              lod,
              metres: walk.params?.metres,
              delta,
              footwayTriangles: mesh.indices.length / 3,
              seatTriangles: sizes.at(-1) ?? 0,
              target: target.at,
              source: target.source,
              instanceId: walk.id,
              shape,
              count,
              seats: namedSeats.map((seat) => ({ at: seat.at, yaw: seat.yaw })),
              ends: [stations[0], stations.at(-1)],
            }),
          );
      }
      if (purpose === "seat")
        assert.ok(
          sizes[0]! > sizes[1]! && sizes[1]! > sizes[2]!,
          "Use the bench's three genuine LODs",
        );
    },
    30_000,
  );

const localVeto = (context: NonNullable<VectorMap["context"]>): VectorMap => ({
  ...riverTown,
  features: riverTown.features.map((f) =>
    f.id === "South-lanes"
      ? { ...f, context: { ...f.context, ...context } }
      : f,
  ),
});
const unclosed = crescent(10.4);
const smallSettlement: VectorMap = {
  ...unclosed,
  context: { ...unclosed.context, density: 0.12, urbanDetail: 0.82 },
  features: unclosed.features.flatMap((f) => {
    if (f.id === "Orchard-district") return [];
    if (f.kind === "area" && f.role === "city")
      return [
        { ...f, role: "settlement" as const, context: { density: 0.12 } },
      ];
    return [f];
  }),
};
const denials = [
  [
    "a small settlement even with a legal road polygon",
    smallSettlement,
    centreOwner,
  ],
  [
    "broad Mill drawing without any credible shaded path",
    broadMill(1),
    centreOwner,
  ],
  [
    "a planted owner without a fit or a second walk",
    crescent(6.7, 41),
    centreOwner,
  ],
  ["an authored parks zero", localVeto({ parkPaths: 0 }), eastBankOwner],
  [
    "a private residential lease",
    localVeto({ landUse: "residential" }),
    eastBankOwner,
  ],
  ["a work-site lease", localVeto({ landUse: "industrial" }), eastBankOwner],
  [
    "the independently inherited non-Russian district",
    localVeto({ region: "american" }),
    eastBankOwner,
  ],
  [
    "an open authored road rather than a bounded site",
    {
      ...unclosed,
      features: unclosed.features.map((f) =>
        f.kind === "line" && f.id === "Side-arc" ? { ...f, points: f.points.slice(0, -1) } : f,
      ),
    },
    centreOwner,
  ],
  ["a neighbouring signed owner", riverTown, { x: -2, z: -1 }],
] as const;
for (const [name, map, page] of denials)
  it(
    "does not build on " + name,
    async () => {
      const [before, after] = await Promise.all([
        openVectorGeneration(map, { groveDestinations: false }).page({
          page,
          lod: 1,
        }),
        openVectorGeneration(map).page({ page, lod: 1 }),
      ]);
      assert.deepEqual(before.issues, []);
      assert.deepEqual(after.issues, []);
      assert.equal(findWalk(after.instances).length, 0);
      assert.ok(after.instances.some((i) => i.classId === "road"));
      if (map.seed === 41)
        assert.ok(
          after.instances.filter(
            (i) =>
              i.classId === "tree" &&
              i.at.x > 25 &&
              i.at.x < 100 &&
              i.at.z > 34 &&
              i.at.z < 82,
          ).length >= 8,
        );
      changed(before.instances, after.instances);
    },
    20_000,
  );

it("keeps canonical geometry if the complete optional wire packet is declined", async () => {
  const a = await openVectorGeneration(riverTown, {
    groveDestinations: false,
  }).page({ page: eastBankOwner, lod: 1 });
  let denied = false;
  const b = await openVectorGeneration(riverTown).page({
    page: eastBankOwner,
    lod: 1,
    admitStreetFront(_baseline, proposal) {
      if (findWalk(proposal.instances).length) {
        denied = true;
        return false;
      }
      return false; // Keep other optional fronts comparable to the ordinary CPU baseline.
    },
  });
  assert.equal(denied, true);
  assert.deepEqual(
    b,
    a,
    "The path, bench and absence of affected grass all decline as one decision",
  );
}, 30_000);

it("does not touch the existing signed service-court byte ceiling replay", async () => {
  const legacy = present(
    russiaWorldExamples.find((e) => e.map.seed === 101)?.map,
  );
  const page = { x: 1, z: 0 },
    lod = 1;
  const [before, after] = await Promise.all([
    openVectorGeneration(legacy, { groveDestinations: false }).page({
      page,
      lod,
    }),
    openVectorGeneration(legacy).page({ page, lod }),
  ]);
  assert.deepEqual(before.issues, []);
  assert.equal(findWalk(after.instances).length, 0);
  assert.deepEqual(
    after,
    before,
    "Existing garage owner and its byte ceiling are not touched by woodland siting",
  );
  const stamp = { page, lod, epoch: 1, revision: 1 } as const;
  const measure = (result: typeof after) =>
    packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
  assert.equal(measure(after), measure(before));
  assert.ok(measure(after) < LIMITS.pageBytes);
  if (process.env.GROVE_RECEIPT === "1")
    console.log(
      JSON.stringify({
        existingServiceCourtSeed: 101,
        page,
        lod,
        exactEqualBytes: measure(after),
        operativeWireLimit: LIMITS.pageBytes,
        legacyThreshold: 8_600_000,
      }),
    );
}, 20_000);

const woodlandDraws = (rows: readonly Instance[]) =>
  rows.filter((i) => i.providerId === "generation:edge-flora" &&
    typeof i.params?.groveFarRadius === "number");
const triCount = (i: Instance) => i.meshes.reduce((s, m) => s + m.indices.length / 3, 0);
const reachFrom = (item: Instance) => Math.max(...item.meshes.map(m => {
  let extent = 0;
  for (let n = 0; n < m.positions.length; n += 3)
    extent = Math.max(extent, Math.hypot(m.positions[n]!, m.positions[n + 2]!));
  return extent;
}));

for (const [label, map, page] of [
  ["River Town", riverTown, eastBankOwner],
  ["Mill green pocket", broadMill(47), centreOwner],
] as const)
  it(label + " retains a mixed, low-cost subset of native woodland at Far", async () => {
    const session = openVectorGeneration(map);
    const far = await session.page({page, lod: 2});
    const mid = await session.page({page, lod: 1});
    assert.deepEqual(far.issues, []);
    assert.deepEqual(mid.issues, []);
    const flora = woodlandDraws(far.instances);
    const midById = new Map(mid.instances.map(i => [i.id, i]));
    assert.ok(flora.length >= 16 && flora.length <= 64);
    assert.ok(flora.length < mid.instances.filter(i => i.params?.habitat === "grove").length / 2);
    assert.ok(flora.some(i => i.params?.brush) && flora.some(i => !i.params?.brush));
    assert.ok(new Set(flora.map(i => triCount(i))).size >= 3,
      "Both grass heights and bush silhouettes, not the same instance repeated");
    assert.ok(flora.reduce((count, i) => count + triCount(i), 0) < 2400);
    const geometry = new Set(flora.flatMap(i => i.meshes.map(m => m.positions)));
    const atlases = new Set(flora.flatMap(i => i.meshes.map(m => m.surfaceMap?.rgba)));
    assert.ok(geometry.size <= 15 && atlases.size <= 2 && !atlases.has(undefined),
      "Use shared LOD prototypes and native leaf sheet");
    const walk = present(findWalk(far.instances)[0]);
    const seats = far.instances.filter(i => i.classId === "bench" && i.id.startsWith(walk.id + ":"));
    const seatClear = new Map(seats.map(i => [i, reachFrom(i) + 0.55]));
    const grid = new SurfaceGrid(far.bounds);
    for (const i of far.instances)
      if (i.classId === "terrain" || i.classId === "water" || i.classId === "public-paving" ||
        i.meshes.some(m => m.material === "routes:walk" || m.material === "routes:road"))
        for (const m of i.meshes) Array.from(grid.add(i, m));
    for (const i of flora) {
      const native = present(midById.get(i.id), "Far root does not need a second, shifted occurrence");
      assert.deepEqual([i.at, i.yaw, i.params?.brush], [native.at, native.yaw, native.params?.brush]);
      assert.ok(triCount(i) < triCount(native));
      assert.ok(reachFrom(i) <= Number(i.params?.groveFarRadius));
      for (const [seat, r] of seatClear)
        assert.ok(Math.hypot(i.at.x - seat.at.x, i.at.z - seat.at.z) +
          1e-6 >= r + Number(i.params?.groveFarRadius));
      for (const mesh of i.meshes) {
        const positions = mesh.positions;
        for (let n = 0; n < positions.length; n += 3) {
          const q = offset(i.at, i.yaw, positions[n]!, positions[n + 2]!);
          const ground = grid.sample(q.x, q.z, i.at.y);
          assert.equal(ground?.kind, "terrain", "Neither blade nor root extends across the walk, road or water");
          // Bottom of each two-sided fan: both stem sockets remain buried.
          if (n % 6 === 0) assert.ok(i.at.y + positions[n + 1]! <= ground!.y + .002);
        }
      }
    }
    const stamp = { page, lod: 2 as const, epoch: 1, revision: 1 };
    assert.ok(packetBytes(readPacket({stamp,result:far,elapsedMs:0}, stamp)) < LIMITS.pageBytes);
    if (map === riverTown) {
      const edge = far.bounds.max.x;
      const extra = await session.page({page,lod:2,crop:{
        min:{x:edge,z:far.bounds.min.z},
        max:{x:edge+128,z:far.bounds.max.z},
      }});
      assert.deepEqual(extra.issues, []);
      assert.deepEqual(woodlandDraws(extra.instances), [],
        "An extra owner requested only for overhangs does not seed a truncated group");
    }
  }, 30_000);

it("does not project understory through a hand-painted vegetation veto or across native park and climate controls", async () => {
  const map = broadMill(47);
  const local: VectorMap = {...map, features: [...map.features,{
    id:"No-cover-strip",kind:"area",role:"context",priority:12,
    points:[at(33,52.3),at(74,59.45),at(74,59.83),at(33,52.68)],
    context:{plantCover:0},
  }]};
  const shot = async (drawing: VectorMap) => {
    const page = await openVectorGeneration(drawing).page({page:centreOwner,lod:2});
    assert.deepEqual(page.issues, []);
    return woodlandDraws(page.instances);
  };
  const [normal, masked] = [await shot(map), await shot(local)];
  assert.ok(masked.length > 0, "Retain greenery outside the small deliberate clearing");
  const a = local.features.at(-1)!;
  assert.ok(a.kind === "area");
  const crosses = (i: Instance) => segmentDistance(i.at,a.points[0]!,a.points[1]!) <
    Number(i.params?.groveFarRadius) && i.at.x>34 && i.at.x<73;
  assert.ok(normal.some(i => crosses(i) &&
    segmentDistance(i.at,a.points[0]!,a.points[1]!) > .5),
    "The narrow strip hits real fan envelope even outside its center");
  assert.ok(!masked.some(crosses));
  for (const context of [
    {winter: 1}, {snow: 1}, {warmth: .87,wetness: 0}, {plantCover: 0},
    {parkPaths: .8}, {region: "american" as const}, {urbanDetail: 0},
  ]) assert.deepEqual(await shot({...map,context:{...map.context,...context}}), []);
}, 30_000);
