import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Page,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { projectStreet, streets } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- Use the worker's immutable signed vector windows.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Bound the same complete native service.
import { boundsOf } from "../../../asset-packs/generation/core";
// eslint-disable-next-line no-restricted-imports -- Inspect the actual legacy geometry fitter.
import { fitCurbStops } from "../../../asset-packs/generation/urban/tram-stop-access";
// eslint-disable-next-line no-restricted-imports -- Audited signed planner, not a local crossing workaround.
import { recoveryStops } from "../../../asset-packs/generation/urban/tram-stop-recovery";
// eslint-disable-next-line no-restricted-imports -- Read the exact service chain without inventing a route.
import { services } from "../../../asset-packs/generation/urban/service";
// eslint-disable-next-line no-restricted-imports -- The native frame requires signed rotation.
import { offset } from "../../../asset-packs/generation/urban/metric";

function example(name: string) {
  const found = russiaWorldExamples.find((x) => x.name.endsWith(name));
  if (!found) throw Error("Missing editor map " + name);
  return found.map;
}
const city = example("Capital avenue");
const uneven: VectorMap = {
  ...city,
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
const cases = [
  { map: city, page: { x: -2, z: 2 }, at: { x: -151.4933, z: 307.8089 }, lod: 1 },
  { map: uneven, page: { x: -3, z: 2 }, at: { x: -327.3729, z: 328.8106 }, lod: 0 },
] as const;

/** @param map - The editable world source. @returns The same signed layout
 * accessors used for worker planning; no local substitute geography. */
function observer(map: VectorMap) {
  const prepared = prepareMap(map).prepared;
  if (!prepared) throw Error("Invalid source map");
  const fetch = (bounds: ReturnType<typeof pageBounds>) => {
    const visible = prepared.featuresFor(bounds),
      surface = surfaceFor(visible);
    return {
      map: visible,
      bounds,
      surface,
      reservations: caveReservations(visible, surface),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
    };
  };
  return (page: Page, bounds = pageBounds(page)) => {
    const { surface, ...window } = fetch(bounds);
    const input = {
      ...window,
      page,
      lod: 1 as const,
      contextAt: prepared.contextAt,
      transitAt: fetch,
      resolve: () => Promise.reject(Error("Wire audit does not resolve an asset")),
    };
    return { input, surface, plan: streets(input, surface) };
  };
}
const gap = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

for (const { map, page, at, lod } of cases)
  it(
    "fills only a legal two-bank waiting point in seed " + String(map.seed),
    async () => {
      const read = observer(map),
        local = read(page);
      const road = local.plan.pieces.find((i) => i.classId === "road" && gap(i.at, at) < 0.004);
      const course = road?.route.tram?.[0];
      if (!road || !course) throw Error("Missing world-generated candidate");
      const neighbours = [page, { x: page.x + 1, z: page.z }, { x: page.x, z: page.z - 1 }];
      const order = (pages: readonly Page[]) => {
        const readFresh = observer(map);
        return pages.map((p) => {
          const x = readFresh(p);
          expect(x.plan.issues).toEqual([]);
          return [...recoveryStops(x.input, x.surface, x.plan)].sort();
        });
      };
      const signed = order(neighbours);
      expect(signed[0]).toEqual([road.id]);
      expect(signed).toEqual(order(neighbours.slice().reverse()).reverse());

      const generate = openVectorGeneration(map);
      const packet = await generate.page({ page, lod });
      expect(packet.issues).toEqual([]);
      const authored = packet.instances.find((i) => i.id === road.id);
      if (!authored) throw Error("Missing the route's signed native occurrence");
      expect(authored.params?.tramStops).toBe(2);
      expect(
        authored.meshes.flatMap((m) =>
          (m.surfaces ?? []).filter((s) => s.part.endsWith(".tactile")),
        ),
      ).toHaveLength(2);

      const route = services(local.input, local.surface, local.plan.towns).find(
        (i) => i.id === course.id,
      );
      if (!route) throw Error("Missing full inferred itinerary");
      const full = read(page, boundsOf(route.path.flatMap((p) => [p.a, p.b])));
      const stops = full.plan.pieces.flatMap((piece) => {
        const t = piece.route.tram?.[0],
          context = full.input.contextAt(piece.at);
        if (piece.classId !== "road" || t?.id !== course.id) return [];
        if (t.end < course.start - 650 || t.start > course.end + 650) return [];
        const { meshes, ports } = projectStreet(piece.route, context, 1);
        const legacy = fitCurbStops(piece.route, meshes, ports, 1, context.urbanDetail ?? 1);
        return legacy.map((hit) => ({
          side: hit.side,
          at: t.start + hit.at * (t.end - t.start),
          piece,
        }));
      });
      const context = full.input.contextAt(road.at);
      const native = projectStreet(road.route, context, lod);
      expect(
        fitCurbStops(road.route, native.meshes, native.ports, lod, context.urbanDetail ?? 1),
      ).toEqual([]);
      const added = fitCurbStops(
        road.route,
        native.meshes,
        native.ports,
        lod,
        context.urbanDetail ?? 1,
        true,
      );
      expect(added.map((hit) => hit.side)).toEqual([-1, 1]);
      const support = new SurfaceGrid({
        min: { x: road.at.x - 112, z: road.at.z - 112 },
        max: { x: road.at.x + 112, z: road.at.z + 112 },
      });
      for (const mesh of authored.meshes) Array.from(support.add(authored, mesh));
      const tip = offset(road.at, road.yaw, course.a.x, course.a.z);
      const heading = road.yaw + Math.atan2(course.b.x - course.a.x, course.b.z - course.a.z);
      let contacts = 0;
      const oldOwners = new Map<string, Page>();
      for (const hit of added) {
        const chain = course.start + hit.at * (course.end - course.start);
        const before = stops.filter((s) => s.side === hit.side && s.at < chain).at(0);
        const other = stops.filter((s) => s.side === hit.side && s.at > chain);
        const lead = stops
          .filter((s) => s.side === hit.side && s.at < chain)
          .sort((a, b) => b.at - a.at)[0];
        const tail = other.sort((a, b) => a.at - b.at)[0];
        if (!before || !lead || !tail) throw Error("Recovery has no physical legacy anchors");
        expect(tail.at - lead.at).toBeGreaterThan(520);
        expect(Math.min(chain - lead.at, tail.at - chain)).toBeGreaterThan(170);
        expect(Math.max(chain - lead.at, tail.at - chain)).toBeLessThan(470);
        console.log("Recovered waiting gap", map.seed, hit.side, {
          previous: tail.at - lead.at,
          left: chain - lead.at,
          right: tail.at - chain,
        });
        for (const old of [lead, tail]) {
          const o = owner(old.piece.at);
          oldOwners.set(JSON.stringify(o), o);
        }
        for (let d = 0.65; d < course.end - course.start - 0.65; d += 0.5) {
          const curb = offset(tip, heading, hit.tactileX, d),
            wheel = offset(tip, heading, hit.side * 1.4, d);
          expect(support.sample(curb.x, curb.z, 5.3)?.kind).toBe("walk");
          expect(support.sample(wheel.x, wheel.z, 5.08)?.kind).toBe("road");
          contacts += 2;
        }
      }
      expect(contacts).toBeGreaterThan(400);
      const rows = [];
      for (const p of oldOwners.values()) rows.push(await generate.page({ page: p, lod }));
      for (const row of rows) {
        expect(row.issues).toEqual([]);
        const originals = stops.filter((s) => row.instances.some((i) => i.id === s.piece.id));
        for (const { piece } of originals)
          expect(row.instances.find((i) => i.id === piece.id)?.params?.tramStops).toBe(2);
      }
      const far = await generate.page({ page, lod: 2 });
      expect(far.instances.find((i) => i.id === road.id)?.params?.tramStops).toBe(0);
    },
    45000,
  );

it("does not recover stops on the drawn river service or within an already-served avenue", () => {
  for (const [map, pages] of [
    [
      example("Tram service yard"),
      [
        { x: -3, z: -2 },
        { x: 0, z: -2 },
        { x: 1, z: -2 },
      ],
    ],
    [
      example("Metropolitan sports esplanade"),
      [
        { x: -1, z: 1 },
        { x: 2, z: 1 },
      ],
    ],
    [
      { ...city, context: { ...city.context, region: "american" } },
      [
        { x: -2, z: 2 },
        { x: 0, z: 2 },
      ],
    ],
  ] as const) {
    const read = observer(map);
    for (const page of pages) {
      const x = read(page);
      expect(x.plan.issues).toEqual([]);
      expect(recoveryStops(x.input, x.surface, x.plan).size).toBe(0);
    }
  }
});
