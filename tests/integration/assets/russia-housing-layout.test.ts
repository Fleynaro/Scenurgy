import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  brezhnevkaCards,
  decodeBlock,
  decodeBrezhnevka,
  decodeStalinka,
  khrushchyovkaCards,
  measureHousing,
  planPanelCourt,
  stalinkaCards,
  surveyStalinka,
  type HousingRecipe,
  type PanelRecipe,
  type PlanRect,
} from "@scenurgy/russia-pack/urban";

/** @param a - First lease. @param b - Second lease. @returns Positive-area intersection only. */
function intersects(a: PlanRect, b: PlanRect) {
  return a.min[0] < b.max[0] && b.min[0] < a.max[0] && a.min[1] < b.max[1] && b.min[1] < a.max[1];
}

const low: PanelRecipe = {
  kind: "khrushchyovka",
  params: decodeBlock({ sections: 1, floors: 5, roof: "gable", pitch: 17, finish: "brick", wear: 0.72 }),
};
const lift: PanelRecipe = {
  kind: "brezhnevka",
  params: decodeBrezhnevka({ sections: 1, floors: 9, annexDepth: 1.5, shoulder: 0.6, grime: 0.73 }),
};
const multi: PanelRecipe = {
  kind: "brezhnevka",
  params: decodeBrezhnevka({ sections: 2, floors: 7, stagger: -1.18, finish: "ceramic" }),
};

it("keeps a joined left/right masonry L, not a fictitious full rectangular footprint", () => {
  for (const corner of ["left", "right"] as const) {
    const p = decodeStalinka({
      corner,
      sections: 2,
      flankBays: 2,
      bayWidth: 3.2,
      depth: 15,
      pavilionBays: 3,
      wingBays: 6,
      floors: 4,
      age: 0.6,
      wear: 0.76,
    });
    const q = measureHousing({ kind: "stalinka", params: p }, 26791);
    const [bar, elbow, wing] = q.occupied;
    if (!bar || !elbow || !wing) throw Error("Incomplete masonry L");
    const face = corner === "left" ? 0 : 1;
    expect(corner === "left" ? elbow.footprint.max[0] : elbow.footprint.min[0]).toBeCloseTo(
      face === 0 ? bar.footprint.min[0] : bar.footprint.max[0],
    );
    expect(wing.footprint.max[1]).toBeCloseTo(-7.5);
    expect(wing.footprint.min[1]).toBeCloseTo(-26.7);
    expect(intersects(bar.footprint, wing.footprint)).toBe(false);
    expect(q.ground.map((g) => g.id)).toEqual(["street.base", "corner.base", "wing.base"]);
    expect(q.entries).toHaveLength(2);
    expect(q.entries.every(({ normal, approach }) => normal[1] === 1 && approach[1] > 7.5)).toBe(true);
    for (const lod of [0, 1, 2]) {
      const { d, entries } = surveyStalinka(p, 26791, lod, true);
      expect(entries).toEqual([]);
      expect(d.galleryControls).toHaveLength(2);
      const panes = d.shapes.filter((s) => s.type === "WindowPane");
      expect(panes.some((s) => s.id.startsWith("corner.back."))).toBe(false);
      expect(panes.some((s) => s.id.startsWith(corner === "left" ? "street.west." : "street.east."))).toBe(false);
    }
  }
});

it("groups real rotated slabs, clear entrances and shoulder passages without altering the stock", () => {
  const a = measureHousing(low, 1093);
  const b = measureHousing(lift, 7721);
  const c = measureHousing(multi, 6112);
  const u = planPanelCourt({ spine: c, left: a, right: b, gap: 4.25 });
  const l = planPanelCourt({ spine: a, right: c, gap: 6.25 });
  expect(u.shape).toBe("U");
  expect(l.shape).toBe("L");
  for (const plan of [u, l]) {
    expect(plan.passages).toHaveLength(plan.modules.length - 1);
    for (const m of plan.modules) {
      expect(m.entries.length).toBeGreaterThan(0);
      expect(m.entries).toHaveLength(m.stock.recipe.params.sections);
      for (const e of m.entries) {
        expect(e.usableWidth).toBeGreaterThanOrEqual(0.75);
        expect(e.stairWidth).toBeGreaterThanOrEqual(e.usableWidth);
        expect(e.landingRise).toBeCloseTo(m.stock.recipe.params.plinth);
      }
      expect(m.ground.length).toBeGreaterThanOrEqual(m.occupied.length);
      expect(intersects(m.footprint, plan.court)).toBe(false);
      expect(m.entries.every(({ normal }) =>
        m.id === "left" ? normal[0] === 1 : m.id === "right" ? normal[0] === -1 : normal[1] === 1,
      )).toBe(true);
      for (const p of plan.passages) {
        expect(p.max[1] - p.min[1]).toBeGreaterThanOrEqual(4);
        expect(intersects(p, m.footprint)).toBe(false);
      }
      for (const n of plan.modules) {
        if (m === n) continue;
        expect(intersects(m.footprint, n.footprint)).toBe(false);
        for (const entry of m.entries) expect(intersects(entry.clearance, n.footprint)).toBe(false);
      }
    }
  }
  expect(u.modules[1]?.stock).toBe(a);
  expect(u.modules[2]?.stock).toBe(b);
  expect(planPanelCourt({ spine: c, left: a, right: b, gap: 4.25 })).toEqual(u);
  expect(() => planPanelCourt({ spine: a, left: b, gap: 3.99 })).toThrow(/clearance/u);
  expect(() => planPanelCourt({ spine: a })).toThrow(/return arm/u);
  expect(() => measureHousing(low, -1)).toThrow(/variation/u);
  const stopped = new AbortController();
  stopped.abort();
  expect(() => measureHousing(low, 1093, stopped.signal)).toThrow();
});

/** @param batch - Chosen real native model. @returns Detached metrics (bytes are not VRAM). */
function nativeCost(batch: Awaited<ReturnType<GalleryBuilder["build"]>>) {
  let bytes = 0, triangles = 0;
  for (const m of batch.meshes) {
    bytes += m.positions.byteLength + m.indices.byteLength + (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) + (m.surfaces?.length ?? 0) * 160;
    triangles += m.indices.length / 3;
  }
  return { triangles, bytes };
}

it("all measured bounds enclose actual Native meshes, and each Near/Mid/Far has the same door parts", async () => {
  const compact: HousingRecipe = {
    kind: "stalinka",
    params: decodeStalinka({ corner: "right", sections: 1, wingBays: 3, floors: 3, roof: "flat" }),
  };
  const fixtures = [[low, khrushchyovkaCards[0]], [lift, brezhnevkaCards[0]], [compact, stalinkaCards[0]]] as const;
  const costs: Record<string, { triangles: number; bytes: number }[]> = {};
  for (const [r, card] of fixtures) {
    if (!card) throw Error("Infrastructure lost a native housing card");
    const q = measureHousing(r, 40721);
    costs[r.kind] = [];
    let prior = Infinity;
    for (const lod of ["near", "mid", "far"] as const) {
      // Regional recipes omit disabled optional controls to preserve historical
      // pins. Models validates a complete form, including those explicit defaults.
      const options = r.kind === "khrushchyovka"
        ? { groundShop: "none", entranceSide: "front", interior: false } : {};
      const m = await card.build(checkedGalleryValues(card, { ...options, ...r.params, lod, seed: 40721, destructible: false }));
      const parts = new Set(m.meshes.flatMap((b) => (b.surfaces ?? []).map((s) => s.part)));
      for (const e of q.entries) for (const leaf of e.leaves) expect(parts.has(leaf)).toBe(true);
      // Batched vertex resources and emitted primitives are independent
      // evidence of the analytical placement bounds, not the same survey.
      for (const b of m.meshes) {
        for (let j = 0; j < b.positions.length; j += 3) {
          const x = b.positions[j] ?? Infinity, z = b.positions[j + 2] ?? Infinity;
          if (
            x < q.bounds.min[0] - 1e-4 || x > q.bounds.max[0] + 1e-4 ||
            z < q.bounds.min[1] - 1e-4 || z > q.bounds.max[1] + 1e-4
          ) throw Error("Underestimated " + r.kind + " " + lod + " stock");
        }
      }
      const c = nativeCost(m);
      expect(c.triangles).toBeLessThan(prior);
      expect(c.bytes).toBeLessThan(4 * 1024 * 1024);
      prior = c.triangles;
      costs[r.kind]?.push(c);
    }
  }
  console.info("Native regional stock measured bytes/triangles (Near, Mid, Far):", JSON.stringify(costs));
}, 20000);
