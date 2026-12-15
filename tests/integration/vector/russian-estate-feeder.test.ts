import {
  createResolver, LIMITS, macroFeatures, openVectorGeneration, owner, pageBounds,
  type Context, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor, caveReservations } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const region = "~auto:0:0:region";
const area = [
  { x: -64.5585787, z: -86.6494822 }, { x: 20.6905248, z: -72.8343126 },
  { x: 19.1115, z: 15.5245 }, { x: -77.9859415, z: -1.9654170 },
] as const;
const context = {
  era: "modern", region: "russia", density: 0.71, cost: 0.42,
  urbanDetail: 0.85, warmth: 0.46,
} as const satisfies Context;
const map: VectorMap = { mode: "exterior", version: 1, seed: 176, context, features: [] };
const first = { x: -1, z: -1 };
const next = { x: 0, z: -1 };
const resolve = createResolver([], { domain: "exterior" });

const contains = (p: XZ) => area.every((a, i) => {
  const b = area[(i + 1) % area.length];
  return !!b && (b.x - a.x) * (p.z - a.z) > (b.z - a.z) * (p.x - a.x);
});

function terrain(page: Page) {
  const bounds = pageBounds(page);
  const known = { ...map, features: macroFeatures(map, bounds, []) };
  const surface = surfaceFor(known);
  return { map: known, bounds, surface, reservations: caveReservations(known, surface) };
}

function site(page: Page, c: Context = context) {
  const { surface, ...drawing } = terrain(page);
  const input = {
    ...drawing, page, lod: 1 as const, resolve, contextAt: () => c,
    surveyAt: (p: XZ) => terrain(owner(p)),
  };
  const plan = streets(input, surface);
  return { plan, input: publicWay(plan, input, surface).layout, surface };
}

/** Scoped addresses from the production planner, not the old lattice fallback. */
const reclaimed = (p: { readonly id: string; readonly at: XZ }) =>
  p.id.includes('"estate-feeder"') && contains(p.at);

describe("real estate streets that survived a cross-town junction", () => {
  it("recovers fitted side leases without resurrecting the rejected full four edges", () => {
    const a = site(first), b = site(next);
    const live = frontages(a.plan, a.input, a.surface).filter(reclaimed);
    expect(live.length).toBeGreaterThan(0);
    const without = { ...a.plan, fronts: new Map(
      [...a.plan.fronts].filter(([road]) => !a.plan.estateFeeders.has(road)),
    ), estateFeeders: new Set<typeof a.plan.pieces[number]>() };
    expect(frontages(without, a.input, a.surface).filter((p) => contains(p.at))).toEqual([]);
    for (const p of live) {
      const piece = [...a.plan.estateFeeders].find((r) => r.id === p.corridor);
      if (!piece) throw Error("Missing actually cut access road");
      const span = piece.route.links[0];
      if (!span) throw Error("Missing certified native road section");
      expect(piece.classId).toBe("road");
      expect(span.deck).toBeUndefined();
      expect(p.roadWidth).toBe(span.width);
      expect(p.kerbReach).toBeCloseTo(0.4, 9);
      const frontage = relative(piece.at, piece.yaw, p.at);
      expect(Math.abs(frontage.x) - p.depth / 2 - p.verge - p.kerbReach)
        .toBeCloseTo(span.width / 2, 6);
      expect(a.plan.kept.filter((e) => e.source === region &&
        contains({ x: (e.a.x + e.b.x) / 2, z: (e.a.z + e.b.z) / 2 }))).toEqual([]);
    }
    expect(new Set(live.map((p) => p.corridor + ":" + String(p.block))).size).toBe(live.length);
    const fromOther = new Map(frontages(b.plan, b.input, b.surface).filter(reclaimed).map((p) => [p.id, p]));
    let shared = 0;
    for (const p of live) {
      const q = fromOther.get(p.id);
      if (!q) continue;
      expect(q).toEqual(p);
      shared++;
    }
    // Check at least one real shared parcel; keep this witness honest if a
    // different seed or map revision moves the courtyard away from the seam.
    expect(shared).toBeGreaterThan(0);
  }, 20_000);

  it("has no inferred restored lease on excluded land", () => {
    const { surface, plan, input } = site(first);
    for (const c of [{ ...context, density: 0 }, { ...context, urbanDetail: 0 },
      { ...context, region: "american" }, { ...context, era: "medieval" },
      { ...context, industry: 1 }] satisfies Context[])
      expect(frontages(plan, { ...input, contextAt: () => c }, surface).filter(reclaimed)).toEqual([]);
    expect(frontages(plan, input, {
      groundAt: surface.groundAt.bind(surface), wetDistance: () => 0,
      waterAt: () => 5,
    }).filter(reclaimed)).toEqual([]);
  }, 20_000);

  it("actually materializes a native connected lot on the blank block", async () => {
    const live = openVectorGeneration(map);
    const seen = new Set<string>();
    const nativeClasses: string[] = [];
    for (const page of [first, next, { x: -1, z: 0 }] as const) {
      const lod = 1;
      const result = await live.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, revision: 1, epoch: 1 } as const;
      expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp)))
        .toBeLessThanOrEqual(LIMITS.pageBytes);
      for (const instance of result.instances.filter(reclaimed)) {
        expect(seen.has(instance.id)).toBe(false);
        expect(owner(instance.at)).toEqual(page);
        nativeClasses.push(instance.classId);
        seen.add(instance.id);
      }
    }
    expect(nativeClasses).toContain("public-paving");
    expect(nativeClasses.some((name) => name === "apartment" || name === "house" || name === "commercial" ||
      name === "bench" || name === "tree")).toBe(true);
  }, 45_000);
});
