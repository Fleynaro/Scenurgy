import { describe, expect, it } from "vitest";
import {
  buildSiteGeometry,
  defaultSiteStock,
  siteStockRegistry,
  stockExtents,
  sitePartAtFace,
  siteStock,
  siteSurfaceBehavior,
} from "@scenurgy/settlement-pack";
import type {
  SiteBatch,
  SiteForm,
  SiteGeometry,
  SitePlacement,
  SitePlan,
  SitePoint,
} from "@scenurgy/settlement-pack";

const still = {
  y: 0,
  water: false,
  road: false,
  bridge: false,
  vegetation: 0,
  rock: 0,
  excluded: false,
};
/** Build a measured single-stock fixture in arbitrary metre scales. */
function isolated(form: SiteForm, variant: number, cellSize = 2): SitePlan {
  const stock = siteStock.find((o) => o.form === form);
  if (!stock) throw Error("Missing stock");
  const style = {
    period: [0.1, 0.49, 0.89][variant % 3] ?? 0,
    richness: 0.23 + 0.3 * (variant % 3),
    hue: variant * 27,
  };
  const item: SitePlacement = {
    id: "renamed-object",
    form,
    width: stock.width,
    depth: stock.depth,
    floors: stock.floors,
    entrance: stock.entrance,
    support: stock.water ? "water" : "land",
    at: [3, 3],
    turn: variant % 2 ? 1 : 0,
    y: 0,
    style,
  };
  return {
    size: 7,
    cellSize,
    seed: 8137 + variant,
    style,
    placed: [item],
    tiles: Array.from({ length: 49 }, () => ({ ...still, water: stock.water })),
    rivers: [],
    lakes: [],
  };
}
/** @param batch - Actual transfer. @param index - Vertex address. @returns Independently decoded world point. */
function point(batch: SiteBatch, index: number): SitePoint {
  const at = (n: number) => batch.positions[3 * index + n] ?? NaN;
  return [at(0), at(1), at(2)];
}
/** Count traced horizontal intersections for one owner, independently of reported bounds/ports.
 * @param g - Actual final draws. @param x - World ray X. @param y - World ray Y.
 * @returns +Z intersections, excluding any horizontal plane. */
function zHits(g: SiteGeometry, x: number, y: number): number[] {
  const hits: number[] = [];
  for (const b of g.batches)
    for (const range of b.parts) {
      if (range.owner === null) continue;
      for (let face = range.firstFace; face < range.firstFace + range.faceCount; face++) {
        const vertex = (j: number) => point(b, b.indices[3 * face + j] ?? -1);
        const a = vertex(0),
          u = vertex(1),
          v = vertex(2);
        const ux = u[0] - a[0],
          uy = u[1] - a[1],
          vx = v[0] - a[0],
          vy = v[1] - a[1],
          det = ux * vy - uy * vx;
        if (Math.abs(det) < 1e-8) continue;
        const s = ((x - a[0]) * vy - (y - a[1]) * vx) / det,
          t = (ux * (y - a[1]) - uy * (x - a[0])) / det;
        if (s >= 0 && t >= 0 && s + t <= 1) hits.push(a[2] + s * (u[2] - a[2]) + t * (v[2] - a[2]));
      }
    }
  return hits;
}

describe("measured site stock geometry", () => {
  it("reads footprints, bounds, normals and every attributed index across all forms, three production styles and both LODs", () => {
    for (const stock of siteStock)
      for (let variant = 0; variant < 3; variant++)
        for (const detail of ["near", "far"] as const) {
          const plan = isolated(stock.form, variant),
            g = buildSiteGeometry(plan, detail),
            o = g.owners[0],
            placed = plan.placed[0];
          if (!o || !placed) throw Error("No emitted stock");
          const halfX = ((placed.turn ? placed.depth : placed.width) * plan.cellSize) / 2,
            halfZ = ((placed.turn ? placed.width : placed.depth) * plan.cellSize) / 2;
          const actualMin = [Infinity, Infinity, Infinity],
            actualMax = [-Infinity, -Infinity, -Infinity];
          for (const b of g.batches) {
            let count = 0;
            for (const part of b.parts) {
              if (part.firstFace !== count || sitePartAtFace(b, count) !== part)
                throw Error("Broken triangle coverage");
              count += part.faceCount;
              if (part.owner !== placed.id) continue;
              for (let i = part.firstFace * 3; i < count * 3; i++) {
                const index = b.indices[i] ?? -1,
                  p = point(b, index);
                for (const j of [0, 1, 2] as const) {
                  actualMin[j] = Math.min(actualMin[j] ?? Infinity, p[j]);
                  actualMax[j] = Math.max(actualMax[j] ?? -Infinity, p[j]);
                }
                const norm = Math.hypot(
                  b.normals[3 * index] ?? NaN,
                  b.normals[3 * index + 1] ?? NaN,
                  b.normals[3 * index + 2] ?? NaN,
                );
                if (
                  Math.abs(norm - 1) > 1e-4 ||
                  !Number.isFinite(norm) ||
                  !p.every(Number.isFinite)
                )
                  throw Error("Non-finite stock vertex or normal");
              }
            }
            expect(count * 3).toBe(b.indices.length);
            expect(sitePartAtFace(b, count)).toBeUndefined();
          }
          for (const i of [0, 1, 2] as const) {
            expect(actualMin[i], stock.form).toBeCloseTo(o.bounds.min[i], 5);
            expect(actualMax[i], stock.form).toBeCloseTo(o.bounds.max[i], 5);
          }
          expect(
            Math.max(Math.abs(o.bounds.min[0]), Math.abs(o.bounds.max[0])),
            stock.form,
          ).toBeLessThanOrEqual(halfX + 0.0001);
          expect(
            Math.max(Math.abs(o.bounds.min[2]), Math.abs(o.bounds.max[2])),
            stock.form,
          ).toBeLessThanOrEqual(halfZ + 0.0001);
        }
  });
  it.each(siteStock)(
    "contains the transferred $form vertices at both scale limits, all quarter turns and off-centre origins",
    (stock) => {
      for (const step of [1, 10])
        for (const turn of [0, 1, 2, 3] as const) {
          const template = isolated(stock.form, turn % 3, step),
            base = template.placed[0];
          if (!base) throw Error("Missing test role");
          const piece = { ...base, turn, at: [4, 3] as const };
          const plan = { ...template, placed: [piece] };
          const extent = stockExtents(piece, step, plan.seed);
          if (!extent) throw Error("Missing preparation");
          const low = [Infinity, Infinity, Infinity],
            high = [-Infinity, -Infinity, -Infinity];
          for (const detail of ["near", "far"] as const) {
            const actual = buildSiteGeometry(plan, detail);
            for (const batch of actual.batches)
              for (const range of batch.parts) {
                if (range.owner !== piece.id) continue;
                for (
                  let j = 3 * range.firstFace;
                  j < 3 * (range.firstFace + range.faceCount);
                  j++
                ) {
                  const vertex = point(batch, batch.indices[j] ?? -1);
                  const x = vertex[0] - step,
                    z = vertex[2];
                  // Express the transferred world vertex in the independently reconstructed
                  // local frame; neither the reported owner bounds nor the planner transform are used.
                  const local = [
                    [x, vertex[1], z],
                    [-z, vertex[1], x],
                    [-x, vertex[1], -z],
                    [z, vertex[1], -x],
                  ][turn];
                  if (!local) throw Error("Invalid orientation");
                  for (const axis of [0, 1, 2] as const) {
                    low[axis] = Math.min(low[axis] ?? Infinity, local[axis] ?? NaN);
                    high[axis] = Math.max(high[axis] ?? -Infinity, local[axis] ?? NaN);
                  }
                }
              }
          }
          for (const axis of [0, 1, 2] as const) {
            expect(low[axis], stock.form).toBeCloseTo(extent.min[axis], 4);
            expect(high[axis], stock.form).toBeCloseTo(extent.max[axis], 4);
          }
        }
    },
  );
  it("changes roof construction with the scoped period and drops work at far detail", () => {
    const old = isolated("house", 0, 4),
      modern = isolated("house", 1, 4);
    const a = buildSiteGeometry(old),
      b = buildSiteGeometry(modern),
      far = buildSiteGeometry(old, "far");
    const has = (g: SiteGeometry, id: string) =>
      g.batches.some((batch) => batch.parts.some((p) => p.part === id));
    expect(has(a, "ridge")).toBe(true);
    expect(has(b, "clerestory")).toBe(true);
    expect(has(b, "ridge")).toBe(false);
    expect(a.batches.reduce((n, s) => n + s.indices.length, 0)).toBeGreaterThan(
      far.batches.reduce((n, s) => n + s.indices.length, 0),
    );
    expect(a.owners.map((o) => o.id)).toEqual(far.owners.map((o) => o.id));
    expect(buildSiteGeometry(old).batches[0]?.positions).toEqual(a.batches[0]?.positions);
  });
  it("measures the actual clear front door and solid adjacent walls", () => {
    const g = buildSiteGeometry(isolated("house", 0, 4));
    const through = zHits(g, 0.015, 1.38),
      beside = zHits(g, 1.5, 1.38);
    expect(through.some((z) => z < 0)).toBe(true);
    expect(through.some((z) => z > 3)).toBe(false);
    expect(beside.some((z) => z > 3)).toBe(true);
    expect(siteSurfaceBehavior("glass", "glazing")).toEqual({ solid: true, opaque: false });
    expect(siteSurfaceBehavior("water", "shallows").solid).toBe(false);
    expect(siteSurfaceBehavior("stone", "threshold").solid).toBe(true);
  });
  it("subdivides terrain and stock without duplicate faces, owner IDs or boundary gaps", () => {
    const p = isolated("tower", 2),
      all = buildSiteGeometry(p),
      parts = [buildSiteGeometry(p, "near", 0, 3), buildSiteGeometry(p, "near", 3, 7)];
    expect(parts.flatMap((g) => g.owners)).toEqual(all.owners);
    for (const batch of all.batches) {
      expect(
        parts
          .flatMap((g) => g.batches)
          .filter((b) => b.material === batch.material)
          .reduce((n, b) => n + b.indices.length, 0),
      ).toBe(batch.indices.length);
    }
    expect(parts.map((g) => [g.coverage.firstRow, g.coverage.endRow])).toEqual([
      [0, 3],
      [3, 7],
    ]);
    expect(() => buildSiteGeometry(p, "far", 4, 8)).toThrow(RangeError);
  });
});

describe("site survey cover and transfer", () => {
  it("retains forest inside a construction exclusion and keeps the road clear", () => {
    const base = isolated("tree", 0, 3),
      tiles = base.tiles.map((t, i) => ({
        ...t,
        excluded: i % 7 !== 3,
        road: i % 7 === 3,
        vegetation: i % 7 === 3 ? 0 : 0.89,
      }));
    const p = { ...base, tiles, placed: [] };
    const g = buildSiteGeometry(p),
      leaf = g.batches.find((b) => b.material === "leaf");
    if (!leaf) throw Error("Painted reservation lost its canopy");
    expect(leaf.parts.some((r) => r.part === "foliage" || r.part === "needles")).toBe(true);
    for (let i = 0; i < leaf.positions.length; i += 3)
      if (Math.abs(leaf.positions[i] ?? 0) < p.cellSize / 2) throw Error("Plant in reserved road");
    const cleared = buildSiteGeometry({ ...p, tiles: tiles.map((t) => ({ ...t, vegetation: 0 })) });
    expect(cleared.batches.some((b) => b.material === "leaf")).toBe(false);
  });
  it("reads level water at both ends of a narrow channel", () => {
    const b = isolated("rock", 0, 2),
      plan = {
        ...b,
        placed: [],
        tiles: b.tiles.map((t, i) => ({ ...t, water: i % 7 === 3, y: i % 7 === 3 ? 0 : 0.6 })),
      };
    const g = buildSiteGeometry(plan),
      water = g.batches.find((b) => b.material === "water");
    if (!water) throw Error("Missing water");
    const z: number[] = [];
    for (const r of water.parts)
      if (r.part !== "ripple")
        for (let i = r.firstFace * 3; i < (r.firstFace + r.faceCount) * 3; i++) {
          const p = point(water, water.indices[i] ?? -1);
          if (p[1] !== 0 || Math.abs(p[0]) > 1.1) throw Error("Channel coverage or datum changed");
          z.push(p[2]);
        }
    expect([Math.min(...z), Math.max(...z)]).toEqual([-7, 7]);
    expect(g.batches.some((b) => b.parts.some((r) => r.part === "bank"))).toBe(true);
  });
  it("places shelf support behind the opening, closes a cave rear, and leaves the tent entry open", () => {
    const shelf = buildSiteGeometry(isolated("shelf", 0));
    const depths = (part: string) =>
      shelf.batches.flatMap((b) =>
        b.parts
          .filter((r) => r.part === part)
          .flatMap((r) => {
            const out: number[] = [];
            for (let i = 3 * r.firstFace; i < 3 * (r.firstFace + r.faceCount); i++)
              out.push(point(b, b.indices[i] ?? -1)[2]);
            return out;
          }),
      );
    expect(Math.max(...depths("back-brace"))).toBeLessThan(Math.min(...depths("back-panel")));
    expect(Math.max(...depths("back-panel"))).toBeLessThan(Math.min(...depths("edge-band")));
    const cave = buildSiteGeometry(isolated("cave", 0, 4)),
      wall = cave.batches.flatMap((b) =>
        b.parts
          .filter((r) => r.part === "chamber")
          .map((r) => b.normals[3 * (b.indices[r.firstFace * 3] ?? -1) + 2]),
      );
    expect(wall[0]).toBeCloseTo(1);
    const tent = buildSiteGeometry(isolated("tent", 0, 4)),
      hits = zHits(tent, 0.035, 1.25);
    expect(hits.some((z) => z < 0)).toBe(true);
    expect(hits.some((z) => z > 1.1)).toBe(false);
  });
  it("resumes inside a single stock at polygon boundaries with identical finished vertices", () => {
    const plan = isolated("hall", 0, 4),
      whole = buildSiteGeometry(plan, "near", 3, 4);
    const pages: SiteGeometry[] = [];
    let firstSurface = 0;
    do {
      const g = buildSiteGeometry(plan, "near", 3, 4, { firstSurface, maxBytes: 12288 });
      pages.push(g);
      if (g.nextSurface === undefined) break;
      expect(g.nextSurface).toBeGreaterThan(firstSurface);
      firstSurface = g.nextSurface;
    } while (pages.length < 100);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.at(-1)?.nextSurface).toBeUndefined();
    for (const batch of whole.batches) {
      const counts = pages.flatMap((g) => g.batches).filter((b) => b.material === batch.material);
      expect(counts.flatMap((b) => Array.from(b.positions))).toEqual(Array.from(batch.positions));
      expect(counts.reduce((n, b) => n + b.indices.length, 0)).toEqual(batch.indices.length);
    }
  });
});

it("does not fabricate later owners after a page has already recorded an exact continuation", () => {
  const plan = isolated("hall", 0, 4);
  const owner = plan.placed[0],
    stock = defaultSiteStock.form("hall");
  if (!owner || !stock) throw Error("Missing hall");
  const calls: string[] = [];
  const registry = siteStockRegistry([
    {
      ...stock,
      build(frame, item, w, d, seed) {
        calls.push(item.id);
        stock.build(frame, item, w, d, seed);
      },
    },
  ]);
  const survey: SitePlan = {
    ...plan,
    placed: [
      { ...owner, id: "first", at: [1, 3] },
      { ...owner, id: "next", at: [5, 3] },
    ],
  };
  const page = buildSiteGeometry(
    survey,
    "near",
    3,
    4,
    { firstSurface: 0, maxBytes: 12288 },
    registry,
  );
  expect(page.nextSurface).toBeGreaterThan(0);
  expect(calls).toEqual(["first"]);
  if (page.nextSurface === undefined) throw Error("Missing resume token");
  const rest = buildSiteGeometry(
    survey,
    "near",
    3,
    4,
    { firstSurface: page.nextSurface, maxBytes: 5242880 },
    registry,
  );
  expect(calls).toEqual(["first", "first", "next"]);
  expect(rest.owners.map((o) => o.id)).toContain("next");
  const whole = buildSiteGeometry(survey, "near", 3, 4);
  for (const native of whole.batches) {
    const joined = [page, rest]
      .flatMap((p) => p.batches)
      .filter((b) => b.material === native.material);
    expect(joined.flatMap((b) => Array.from(b.positions))).toEqual(Array.from(native.positions));
  }
});
