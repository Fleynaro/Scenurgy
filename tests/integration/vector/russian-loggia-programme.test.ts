import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  createResolver, LIMITS, openVectorGeneration, type Page, type ResolveRequest,
} from "@scenurgy/generation-pack";
import { panelDoors, regionalSkyline } from "@scenurgy/generation-pack/providers";
import { brezhnevkaCards, decodeBrezhnevka } from "@scenurgy/russia-pack/urban";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- Probe supplier controls without publishing internal planner API.
import { design } from "../../../asset-packs/generation/resolver/regional-stock";

const context = {
  region: "russia", era: "modern", density: 0.71, cost: 0.42, urbanDetail: 0.85, warmth: 0.46,
} as const;
const providerId = "russia.brezhnevka";
const request: ResolveRequest = {
  id: "bank", classId: "apartment", providerId, seed: 14, lod: 1, frontage: "private",
  maxWidth: 29, maxDepth: 24, context,
  params: { sections: 1, bays: 3, bayWidth: 3.2, depth: 12, floors: 9, stagger: 0 },
};

/** @param meshes - Native local indexed draws, never inferred deck counts.
 * @returns Actual deck extents and their corresponding glazed sill datums.
 * Ignore batched mesh names; ownership lives on the surface ranges. */
function decks(meshes: readonly GalleryMesh[]) {
  const decks = new Map<string, { minX: number; maxX: number; top: number; reach: number }>();
  const panes = new Map<string, number>();
  for (const m of meshes) for (const range of m.surfaces ?? []) {
    const deck = range.part.endsWith(".loggia.deck");
    const suffix = deck ? ".loggia.deck" : ".window.pane";
    if (!range.part.endsWith(suffix)) continue;
    const id = range.part.slice(0, -suffix.length);
    let minX = Infinity, maxX = -Infinity, top = -Infinity, bottom = Infinity, reach = -Infinity;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
      const k = Number(m.indices[i]) * 3;
      const x = Number(m.positions[k]), y = Number(m.positions[k + 1]);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      top = Math.max(top, y);
      bottom = Math.min(bottom, y);
      reach = Math.max(reach, Math.abs(Number(m.positions[k + 2])));
    }
    if (deck) decks.set(id, { minX, maxX, top, reach });
    else panes.set(id, bottom);
  }
  for (const [id, d] of decks) {
    expect(Number(panes.get(id)) - d.top).toBeCloseTo(0.01, 4);
    expect(d.maxX > d.minX).toBe(true);
  }
  return decks;
}

it("fits single and paired banks to the final leased span, independent of LOD and today's weather", () => {
  const runs = new Set<number>(), projections = new Set<number>(), patterns = new Set<string>();
  for (let seed = 0; seed < 40; seed++) {
    const r = { ...request, seed };
    const plan = design(r, "lift-slab");
    const p = decodeBrezhnevka({ ...plan, ...r.params });
    runs.add(p.run);
    projections.add(p.balconyDepth * (1 - p.inset));
    patterns.add([p.phase, p.backShift, p.run].join("/"));
    expect(p.phase + p.run).toBeLessThanOrEqual(p.bays);
    expect((p.phase + p.backShift) % p.stride + p.run).toBeLessThanOrEqual(p.bays);
    expect(design({ ...r, lod: 2 }, "lift-slab")).toEqual(plan);
    const snowy = design({ ...r, context: { ...context, snow: 1, wetness: 1 } }, "lift-slab");
    for (const field of ["phase", "run", "backShift", "inset", "balconyDepth", "cheek"])
      expect(snowy[field]).toBe(plan[field]);
    const baseline = { ...r, params: { ...r.params, frontRate: 0 } };
    expect(panelDoors(r)).toEqual(panelDoors(baseline));
    expect(regionalSkyline(r)).toEqual(regionalSkyline(baseline));
  }
  expect(runs).toEqual(new Set([1, 2]));
  expect(Math.max(...projections)).toBeLessThanOrEqual(1.20001);
  expect(Math.max(...projections) - Math.min(...projections)).toBeGreaterThan(0.35);
  expect(patterns.size).toBeGreaterThan(4);
});

it("leaves low-rise, Western, zero-detail, shallow and explicitly controlled banks alone", async () => {
  for (const r of [
    { ...request, context: { ...context, region: "american" as const } },
    { ...request, context: { ...context, urbanDetail: 0 } },
    { ...request, maxDepth: 13 },
    { ...request, params: { ...request.params, floors: 5 } },
    { ...request, frontage: "retail" as const },
  ]) {
    const p = decodeBrezhnevka({ ...design(r, "lift-slab"), ...r.params });
    expect(p).toMatchObject({ run: 1, backShift: 1, inset: 0.18, balconyDepth: 1.47, slab: 0.15 });
    expect(design(r, "walk-up")).not.toHaveProperty("inset");
  }
  const resolve = createResolver([], { domain: "exterior" });
  const params = { ...request.params, run: 2, phase: 0, backShift: 0, frontRate: 0, backRate: 0 };
  const blank = await resolve({ ...request, params });
  if (!blank.asset) throw Error(blank.issue.message);
  expect(blank.asset.params).toMatchObject(params);
  expect(decks(blank.asset.meshes).size).toBe(0);
  expect((await resolve({ ...request, params: { ...params, run: 0 } })).issue).toBeDefined();
});

it("keeps actual decks clear of the stair entrance and seated below the sill on every native LOD", async () => {
  const card = brezhnevkaCards[0];
  if (!card) throw Error("Missing registered lift-slab card");
  const controls = Array.from({ length: 40 }, (_, seed) =>
    decodeBrezhnevka({ ...design({ ...request, seed }, "lift-slab"), ...request.params }));
  const p = controls.find(q => q.run === 2);
  if (!p) throw Error("Expected a paired bank");
  let ids: string[] | undefined;
  for (const lod of ["near", "mid", "far"]) {
    const { meshes } = await card.build({ ...p, seed: 838, lod });
    const data = decks(meshes);
    expect(data.size).toBeGreaterThan(0);
    for (const d of data.values()) {
      expect(d.maxX <= -p.coreWidth / 2 + 0.0001 || d.minX >= p.coreWidth / 2 - 0.0001).toBe(true);
      expect(d.reach).toBeLessThanOrEqual(p.depth / 2 + p.shoulder + 1.201);
    }
    const keys = [...data.keys()].sort();
    if (ids) expect(keys).toEqual(ids);
    ids = keys;
  }
});

const page = { x: 0, z: -2 };
const sites: readonly { seed: number; pages: readonly Page[]; high: boolean }[] = [
  { seed: 162, pages: [page], high: true }, { seed: 273, pages: [page], high: true },
  { seed: 194, pages: [{ x: -1, z: -1 }], high: false },
  { seed: 237, pages: [{ x: 1, z: -2 }, { x: 1, z: -1 }], high: false },
];
for (const site of sites) it("checks actual lift banks on signed inward court " + String(site.seed), async () => {
  const map = { version: 1, context, mode: "exterior", seed: site.seed, features: [] } as const;
  const session = openVectorGeneration(map);
  const bars = [];
  const ownerId = JSON.stringify(["streets", "~auto:0:0:region", "parcel",
    site.seed === 194 ? -1 : 1, site.seed === 162 ? -1 : -2, site.seed === 162 || site.seed === 194 ? "s" : "n", 1]);
  for (const owner of site.pages) {
    const result = await session.page({ page: owner, lod: 1 });
    expect(result.issues).toEqual([]);
    const stamp = { page: owner, lod: 1 as const, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    bars.push(...result.instances.filter(i => i.classId === "apartment" && i.id.startsWith(ownerId + ":inward-block:bar")));
  }
  const lifts = bars.filter(i => i.providerId === providerId);
  expect(bars).toHaveLength(3);
  expect(lifts).toHaveLength(site.high ? 1 : 0);
  for (const bar of lifts) {
    const p = decodeBrezhnevka(bar.params);
    expect(p).toMatchObject({ bays: 1, phase: 0, backShift: 0, firstFloor: 2 });
    const data = decks(bar.meshes);
    const rear = [...data.keys()].filter(k => k.includes(".rear."));
    const front = [...data.keys()].filter(k => k.includes(".front."));
    const height = p.floors - 1;
    expect(rear).toHaveLength(2 * p.sections * height);
    expect(front.length % height).toBe(0);
    expect(front.length + rear.length).toBe(data.size);
    for (const m of bar.meshes) {
      let x = 0, z = 0;
      for (let i = 0; i < m.positions.length; i += 3) {
        x = Math.max(x, Math.abs(Number(m.positions[i])));
        z = Math.max(z, Math.abs(Number(m.positions[i + 2])));
      }
      expect(x).toBeLessThanOrEqual((p.sections === 1 ? 11.6 : 22.6) / 2 + 0.0001);
      expect(z).toBeLessThanOrEqual(13.4 / 2 + 0.0001);
    }
  }
}, 30_000);
