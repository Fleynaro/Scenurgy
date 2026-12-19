import { expect, it } from "vitest";
import {
  openVectorGeneration,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { createResolver } from "@scenurgy/generation-pack/providers";
import {
  readPacket,
  streetFrontFits,
} from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// The test deliberately reads physical asset and frontage transforms, not an
// inferred rectangular stop or a screenshot bounding box.
// eslint-disable-next-line no-restricted-imports -- Check the measured installed stop.
import {
  fitWaitingBay,
  planWaitingBay,
} from "../../../asset-packs/generation/urban/stop-waiting";
// eslint-disable-next-line no-restricted-imports -- Use the canonical World placement transform.
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import type { Slot } from "../../../asset-packs/generation/urban/pockets";

function example(title: string) {
  const found = russiaWorldExamples.find((e) => e.name.endsWith(title));
  if (!found) throw Error("Missing genuine editor case " + title);
  return found.map;
}
const metro = example("Metropolitan sports esplanade");
const outer: VectorMap = {
  ...example("Capital avenue"),
  seed: 909,
  features: [
    {
      id: "Independent-avenue",
      kind: "area",
      role: "city",
      points: [
        { x: -530, z: -530 },
        { x: 490, z: -574 },
        { x: 554, z: -304 },
        { x: 512, z: 545 },
        { x: -529, z: 560 },
        { x: -581, z: 250 },
      ],
    },
  ],
};

const fixtures = [
  {
    map: metro,
    page: { x: -2, z: -2 },
    closed: -1,
    roadPage: null,
    at: [-149.893725, -143.30098],
    id: ["streets", "Metropolitan-Arena", "parcel", -2, -2, "w", 0],
  },
  {
    map: outer,
    page: { x: -3, z: 2 },
    closed: 1,
    roadPage: { x: -2, z: 2 },
    at: [-269.130066, 332.066229],
    id: ["streets", "Independent-avenue", "parcel", -3, 4, "s", 0],
  },
] as const;

function active(item: Instance, gauge: Instance) {
  const vertices: Array<{ x: number; z: number; y: number }> = [];
  for (const mesh of item.meshes)
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const world = offset(
        item.at,
        item.yaw,
        Number(mesh.positions[i]),
        Number(mesh.positions[i + 2]),
      );
      vertices.push({
        ...relative(gauge.at, gauge.yaw, world),
        y: item.at.y - gauge.at.y + Number(mesh.positions[i + 1]),
      });
    }
  return vertices;
}

for (const { map, page, closed, at, id, roadPage } of fixtures)
  it(
    "keeps a clear covered compartment and the frontage approach at seed " +
      String(map.seed),
    async () => {
      const world = openVectorGeneration(map);
      const source = JSON.stringify(id);
      const measured = [];
      for (const lod of [0, 1, 2] as const) {
        const stamp = { page, lod, epoch: 1, revision: 1 };
        const wire = (result: Awaited<ReturnType<typeof world.page>>) => ({
          stamp,
          result,
          elapsedMs: 0,
        });
        const result = await world.page({
          page,
          lod,
          admitStreetFront: (base, next) =>
            streetFrontFits(wire(base), wire(next)),
        });
        expect(result.issues).toEqual([]);
        const r = readPacket(wire(result), stamp).result;
        const select = (suffix: string) => {
          const p = r.instances.find((i) => i.id === source + ":" + suffix);
          if (!p) throw Error("Missing real stop " + suffix);
          return p;
        };
        const roof = select("platform"),
          seat = select("waiting"),
          sign = select("stop");
        expect(roof.at.x).toBeCloseTo(at[0], 5);
        expect(roof.at.z).toBeCloseTo(at[1], 5);
        expect(roof.params?.left).toBe(closed === -1);
        expect(roof.params?.right).toBe(closed === 1);
        expect(sign.params?.symbol).toBe("bus-stop");
        expect(seat.params?.places).toBe(3);
        expect(seat.at.y).toBe(roof.at.y);
        expect(seat.yaw).toBe(roof.yaw);
        const moved = relative(roof.at, roof.yaw, seat.at);
        expect(moved.x).toBeCloseTo(closed * 0.32, 5);
        expect(Math.abs(moved.z)).toBeLessThan(1e-7);
        const v = active(seat, roof);
        expect(Math.min(...v.map((p) => p.x * closed))).toBeGreaterThanOrEqual(
          -0.521,
        );
        const grid = new SurfaceGrid({
          min: { x: (page.x - 1) * 128, z: (page.z - 1) * 128 },
          max: { x: (page.x + 2) * 128, z: (page.z + 2) * 128 },
        });
        for (const i of r.instances)
          for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
        const hostRoof = active(roof, roof);
        for (const x of [-1.79, -1.59, -1.39, -1.19, -0.99, -0.79, -0.59])
          for (const z of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.75, 0.9]) {
            const q = offset(roof.at, roof.yaw, x * closed, z);
            const walk = grid.sample(q.x, q.z, roof.at.y);
            expect(walk?.kind).toBe("walk");
            expect(walk?.y).toBeCloseTo(roof.at.y, 4);
            if (z <= 0.6)
              expect(
                hostRoof.some((p) => p.y > 2 && Math.abs(p.x - x * closed) < 2),
              ).toBe(true);
          }
        if (lod === 1) {
          // The outer platform and its road have different owners. Only
          // the declared neighbouring packet may supply the missing curb.
          if (roadPage) {
            expect(r.dependencies).toContainEqual(roadPage);
            const nextStamp = { ...stamp, page: roadPage };
            const adjacent = await world.page({ page: roadPage, lod });
            const other = readPacket(
              { stamp: nextStamp, result: adjacent, elapsedMs: 0 },
              nextStamp,
            );
            expect(other.result.issues).toEqual([]);
            const present = new Set(r.instances.map((i) => i.id));
            for (const i of other.result.instances)
              if (
                !present.has(i.id) &&
                [
                  "road",
                  "junction",
                  "public-paving",
                  "terrain",
                  "entry-apron",
                ].includes(i.classId)
              )
                for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
          }
          // Follow three lanes within the clear bay up to the start of
          // the carriageway. This verifies walking geometry, not boarding
          // into a vehicle or compliance with accessibility codes.
          for (const x of [0.7, 1.15, 1.6]) {
            let street = false;
            for (let i = 0; i <= 12; i++) {
              const q = offset(roof.at, roof.yaw, -closed * x, 0.7 + i * 0.25);
              const g = grid.sample(q.x, q.z, roof.at.y);
              if (g?.kind === "road") {
                street = true;
                break;
              }
              expect(g?.kind).toBe("walk");
              expect(g?.y).toBeCloseTo(roof.at.y, 4);
            }
            expect(street).toBe(true);
          }
        }
        measured.push({ roof: roof.at, seat: seat.at, sign: sign.at });
      }
      expect(measured[1]).toEqual(measured[0]);
      expect(measured[2]).toEqual(measured[0]);
    },
    45_000,
  );

it("does not add any furniture or rotate the screen without a fitted host", async () => {
  const open = createResolver([], { domain: "exterior" });
  const request = {
    context: { region: "russia", era: "modern" } as const,
    lod: 1 as const,
    streetside: "platform" as const,
    seed: 114,
  };
  const seat = await open({
    ...request,
    id: "known-native-bench",
    classId: "bench",
  });
  const shallow = await open({
    ...request,
    id: "known-narrow-shelter",
    classId: "shelter",
    params: { left: false, right: true, depth: 1.15 },
  });
  const shelf = await open({
    ...request,
    id: "known-native-canopy",
    classId: "shelter",
    params: { left: false, right: true },
  });
  if (seat.issue || shelf.issue || shallow.issue)
    throw Error("Did not build the actual negative stock");
  expect(fitWaitingBay(shallow.asset, seat.asset, 1)).toBeUndefined();
  expect(fitWaitingBay(undefined, seat.asset, 1)).toBeUndefined();
  expect(fitWaitingBay(shelf.asset, undefined, 1)).toBeUndefined();
  expect(fitWaitingBay(shelf.asset, seat.asset, -1)).toBeUndefined();
  expect(fitWaitingBay(shelf.asset, seat.asset, 1)?.shift).toBe(0.32);
  // Missing shelter is a true early fallback. Do not ask for phantom stock.
  const some = [
    {
      id: "lot:waiting",
      at: { x: 4, z: 0 },
      width: 2.8,
      depth: 1.8,
      streetside: "platform",
      options: [{ classId: "bench" }],
    },
    {
      id: "lot:stop",
      at: { x: 6, z: 0 },
      width: 1.04,
      depth: 1.8,
      streetside: "platform",
      options: [{ classId: "traffic-sign", params: { symbol: "bus-stop" } }],
    },
  ] as const satisfies readonly Slot[];
  let calls = 0;
  expect(
    await planWaitingBay(
      {
        id: "lot",
        at: { x: 0, z: 0 },
        yaw: 0,
        kerbReach: 2,
        context: { region: "russia", era: "modern" },
      },
      some,
      1,
      () => {
        calls++;
        return Promise.reject(Error("No hosted stock to request"));
      },
      { offset, relative, grade: () => 5 },
    ),
  ).toBeUndefined();
  expect(calls).toBe(0);
});
