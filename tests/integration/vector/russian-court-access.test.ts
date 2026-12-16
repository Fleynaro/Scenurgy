import { expect, it } from "vitest";
import {
  createResolver, openVectorGeneration, owner, pageBounds, type Page, type VectorMap,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";
import { clearWalk, frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles, type EnvelopeCache } from "../../../apps/client/games/drive/obstacles";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
// eslint-disable-next-line no-restricted-imports -- use the same local plan as the public generator.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- metre-space samples in the actual apron frame.
import { address, offset } from "../../../asset-packs/generation/urban/metric";

const street = { x: 0, z: -1 };
const home = address("~auto:0:0:region", "parcel", 0, -1, "n", 1);
const garden = address("~auto:0:0:region", "parcel", 0, -1, "n", 0);
const sample = russiaWorldExamples.find(e => e.map.seed === 138);
if (!sample) throw Error("Missing long avenue");
const original = sample.map;

function bank(map: VectorMap, page: Page, missingBank = false) {
  const { prepared } = prepareMap(map);
  if (!prepared) throw Error("Invalid court fixture");
  const local = prepared.forPage(page);
  const surface = surfaceFor(local);
  const input = {
    page, map: local, bounds: pageBounds(page), lod: 1 as const, contextAt: prepared.contextAt,
    reservations: caveReservations(local, surface), resolve: createResolver(),
  };
  const plan = streets(input, surface);
  // A real asymmetric street can retain the outside walk only. Preserve
  // its width and right bank; the left bank alone receives this return.
  const pieces = missingBank ? plan.pieces.map(p => p.classId === "road"
    ? { ...p, route: { ...p.route, links: p.route.links.map(l => ({
      ...l, walks: [0, l.walks?.[1] ?? 1.4] as const,
    })) } } : p) : plan.pieces;
  const survey = { ...plan, pieces };
  return frontages(survey, publicWay(survey, input, surface).layout, surface);
}

it("keeps the existing dwelling, playground and trimmed crossing, filling only the short seam", async () => {
  const plot = bank(original, street).find(p => p.id === home);
  if (!plot?.courtLink) throw Error("Missing residential connection");
  const link = plot.courtLink;
  expect(link.width).toBeCloseTo(5.042738, 5);
  expect(link.depth).toBe(clearWalk);
  expect(owner(link.at)).toEqual(street);
  expect(bank(original, { x: 0, z: 0 }).find(p => p.id === home)?.courtLink).toEqual(link);
  const session = openVectorGeneration(original);
  for (const lod of [0, 1, 2] as const) {
    const packet = await session.page({ page: street, lod });
    expect(packet.issues).toEqual([]);
    const stock = packet.instances;
    const apartment = stock.find(i => i.id === home);
    expect(apartment?.providerId).toBe("buildings.apartments");
    expect(apartment?.at).toMatchObject(plot.at);
    const play = stock.find(i => i.id === garden + ":paving");
    expect(play?.params?.layout).toBe("play");
    expect(stock.some(i => i.id === garden + ":return:1")).toBe(true);
    const repairs = stock.filter(i => i.id === link.id);
    expect(repairs).toHaveLength(1);
    expect(repairs[0]?.params).toMatchObject({ width: link.width, depth: clearWalk, side: 1 });
    const blocks: GroundBlock[] = [];
    const cache: EnvelopeCache = new WeakMap();
    const grid = new SurfaceGrid(packet.bounds);
    for (const item of stock) {
      if (item.classId === "public-paving" || item.classId === "road")
        for (const mesh of item.meshes) for (const _ of grid.add(item, mesh)) void _;
      for (const b of obstacles(item, cache))
        if (b && b.yMax > 5.31 && b.yMin < 7.33) blocks.push(b);
    }
    const start = offset(plot.at, plot.yaw, 0, (plot.depth + clearWalk) / 2);
    // Include both joints, the full public play apron, the existing
    // tapered return and a point ON the receiving native street walk.
    const rejected: number[] = [];
    for (const z of [-0.9, -0.5, 0, 0.5, 0.9]) for (let k = 0; k <= 485; k++) {
      const p = offset(start, plot.yaw, k / 10, z);
      const touch = grid.sample(p.x, p.z, 5.23);
      if (touch?.kind !== "walk" || Math.abs(touch.y - 5.23) > 0.02 ||
        blocks.some(b => {
          const q = relative(b, b.yaw, p);
          return Math.abs(q.x) < b.halfWidth + 0.04 && Math.abs(q.z) < b.halfLength + 0.04;
        })) rejected.push(k);
    }
    expect(rejected.slice(0, 8), "Unwalkable samples, LOD " + String(lod)).toEqual([]);
  }
}, 45000);

it("does not claim the opposite bank, or cover even a small no-build island", () => {
  const plot = bank(original, street).find(p => p.id === home);
  if (!plot?.courtLink) throw Error("Missing control");
  const alternate = bank(original, street, true);
  expect(alternate.find(p => p.id === garden)?.returns.length).toBe(1);
  expect(alternate.find(p => p.id === home)?.courtLink).toBeUndefined();
  const { x, z } = plot.courtLink.at;
  const veto: VectorMap = {
    ...original, features: [...original.features, {
      id: "no-paving", kind: "area", role: "context", context: { density: 0 },
      points: [{ x, z }, { x: x + 0.3, z }, { x: x + 0.3, z: z + 0.3 }, { x, z: z + 0.3 }],
    }],
  };
  const revised = bank(veto, street).find(p => p.id === home);
  expect(revised?.at).toEqual(plot.at);
  expect(revised?.courtLink).toBeUndefined();
});

it("sizes another independently seeded connection, preserving the quiet fringe", async () => {
  const page = { x: -1, z: 0 };
  const map = { ...original, seed: 152 };
  const name = address("~auto:0:0:region", "parcel", -1, 0, "s", 1);
  const result = await openVectorGeneration(map).page({ page, lod: 1 });
  expect(result.issues).toEqual([]);
  const links = result.instances.filter(i => i.id === name + ":court-walk");
  expect(links).toHaveLength(1);
  expect(Number(links[0]?.params?.width)).toBeCloseTo(6.379695, 5);
  const sparse = { ...map, context: { ...map.context, density: 0.27 } };
  expect(bank(sparse, page).some(p => p.courtLink?.accessOnly)).toBe(false);
}, 20000);

it.each(["river", "lake"] as const)("respects the editor's %s and district at the old crossing", role => {
  const link = bank(original, street).find(p => p.id === home)?.courtLink;
  if (!link) throw Error("Missing dry crossing");
  const { x, z } = link.at;
  const points = [
    { x: x - 10, z: z - 10 }, { x: x + 10, z: z - 10 },
    { x: x + 10, z: z + 10 }, { x: x - 10, z: z + 10 },
  ];
  const map: VectorMap = {
    ...original, features: [...original.features,
      { id: "local", kind: "area", role: "district", points, context: { cost: 0.13 } },
      role === "river"
        ? { id: "stream", kind: "line", role, points: [{ x, z: z - 50 }, { x, z: z + 50 }], width: 14 }
        : { id: "pond", kind: "area", role, points },
    ],
  };
  const { prepared } = prepareMap(map);
  if (!prepared) throw Error("Invalid water fixture");
  expect(prepared.contextAt(link.at).cost).toBe(0.13);
  expect(prepared.contextAt({ x: x - 25, z }).cost).toBe(original.context?.cost);
  const surface = surfaceFor(prepared.forPage(street));
  expect(surface.wetDistance(link.at)).toBeLessThan(0);
  expect(surface.waterAt(link.at)).toBeDefined();
  const water = surfaceMeshes(pageBounds(street), surface, () => false)
    .find(i => i.classId === "water");
  expect(water?.meshes[0]?.indices.length).toBeGreaterThan(0);
  // A lake may supplant an inferred town entirely. Check the physical
  // feature, not just absence of one plot id after the town has changed.
  for (const lot of bank(map, street)) if (lot.courtLink) {
    const strip = lot.courtLink;
    expect(surface.wetDistance(strip.at)).toBeGreaterThanOrEqual(11 + Math.hypot(strip.width, strip.depth) / 2);
    expect(strip.id).not.toBe(link.id);
  }
});
