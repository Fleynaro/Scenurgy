import { parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { DrainageField, ReliefSampler } from "@scenurgy/nature-pack";
import type {
  DrainageGrid,
  DrainageOutlet,
  DrainageSurface,
  DrainageResult,
} from "@scenurgy/nature-pack";
import fc from "fast-check";
import { expect, describe, it } from "vitest";

const frame = parseDurableId("fixture:river", "/frame"),
  digest = "a".repeat(64);
const grid = (columns: number, rows: number): DrainageGrid => ({
  frame,
  columns,
  rows,
  originXM: -12,
  originZM: -5,
  spacingM: 3,
});
const port = (
  id: string,
  x: number,
  z: number,
  kind: "terminal" | "frontier" = "terminal",
): DrainageOutlet => ({ id: parseLocalId(id, "/outlet"), x, z, kind });
const source = (heights: readonly number[], window: DrainageGrid): DrainageSurface => ({
  frame,
  digest,
  heightMm: (x, z) =>
    heights[
      ((z - window.originZM) / window.spacingM) * window.columns +
        (x - window.originXM) / window.spacingM
    ],
});
function routed(r: DrainageResult): DrainageField {
  if (r.kind !== "Routed") throw new Error("Expected a fully observed local drainage forest");
  return r;
}

/** Below each candidate water level, test plain graph connectivity to any outlet.
 * This reference has no heap, no parent ordering and no dependence on production traversal. */
function exhaustiveSpill(
  base: readonly number[],
  width: number,
  start: number,
  roots: Set<number>,
): number {
  const levels = [...new Set(base)].sort((a, b) => a - b);
  for (const threshold of levels) {
    if ((base[start] ?? Infinity) > threshold) continue;
    const open = [start],
      seen = new Set(open);
    for (let i = 0; i < open.length; i++) {
      const node = open[i];
      if (node === undefined) throw new Error("Invalid reference queue");
      if (roots.has(node)) return threshold;
      for (let peer = 0; peer < base.length; peer++) {
        const d =
          Math.abs((node % width) - (peer % width)) +
          Math.abs(Math.floor(node / width) - Math.floor(peer / width));
        if (d === 1 && !seen.has(peer) && (base[peer] ?? Infinity) <= threshold) {
          seen.add(peer);
          open.push(peer);
        }
      }
    }
  }
  throw new Error("Oracle never reached its allowed outlet");
}

describe("local coarse drainage", () => {
  it("matches independent minimax levels, deterministic outlet-order permutations and exact contributing counts", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -4, max: 4 }), { minLength: 16, maxLength: 16 }),
        (base) => {
          const w = grid(4, 4),
            outlets = [port("west", 0, 0), port("east", 3, 3, "frontier")],
            roots = new Set([0, 15]);
          const a = routed(DrainageField.plan(source(base, w), w, outlets));
          const b = routed(DrainageField.plan(source(base, w), w, [...outlets].reverse()));
          const actualCounts = new Uint32Array(16);
          for (let i = 0; i < a.size; i++) {
            expect(a.sample(i)).toEqual(b.sample(i));
            expect(a.sample(i).spillMm).toBe(exhaustiveSpill(base, w.columns, i, roots));
            // Count every starting node once along its own route, independent of the
            // production reverse-pop accumulation. Flats may not create a predecessor cycle.
            let node = i;
            const seen = new Set<number>();
            for (;;) {
              if (seen.has(node)) throw new Error("Cycle in downstream path");
              seen.add(node);
              actualCounts[node] = (actualCounts[node] ?? 0) + 1;
              const sample = a.sample(node),
                next = sample.downstream;
              if (next === null) {
                expect(roots.has(node)).toBe(true);
                break;
              }
              expect(
                Math.abs((next % 4) - (node % 4)) +
                  Math.abs(Math.floor(next / 4) - Math.floor(node / 4)),
              ).toBe(1);
              expect(a.sample(next).spillMm).toBeLessThanOrEqual(sample.spillMm);
              node = next;
            }
          }
          for (let i = 0; i < a.size; i++) expect(a.sample(i).contributors).toBe(actualCounts[i]);
          expect(a.outlets).toEqual(outlets);
        },
      ),
      { seed: 41003, numRuns: 55 },
    );
  });

  it("does not invent an exit at an undeclared low boundary or a diagonal crack", () => {
    const w = grid(3, 3),
      base = [0, 7, 0, 7, -5, 8, 0, 9, 0],
      allowed = [port("out", 0, 0, "frontier")];
    const f = routed(DrainageField.plan(source(base, w), w, allowed));
    expect(f.sample(4)).toMatchObject({ baseMm: -5, spillMm: 7 });
    expect(f.sample(0)).toMatchObject({ contributors: 9, downstream: null });
    base.fill(-100);
    allowed.length = 0;
    expect(f.sample(4).baseMm).toBe(-5);
    expect(f.outlets[0]?.kind).toBe("frontier");
    expect(() => f.sample(-1)).toThrow(RangeError);
  });

  it("samples actual pinned relief within exactly the declared metre window and never edits it", async () => {
    const sampler = await ReliefSampler.prepare({
      frame,
      seed: parseWorldSeed(41003),
      featureKey: "watershed",
      datumMm: 0,
      bands: [{ kind: "smooth", wavelengthM: 32, amplitudeMm: 10000 }],
    });
    const w = grid(4, 3),
      points: number[][] = [];
    const local: DrainageSurface = {
      frame,
      digest: sampler.digest,
      heightMm: (x, z) => {
        points.push([x, z]);
        return sampler.heightMm(x, z);
      },
    };
    const outside = sampler.heightMm(-20, 12),
      field = routed(DrainageField.plan(local, w, [port("river", 0, 1)]));
    expect(points).toHaveLength(12);
    expect(new Set(points.map((p) => p.join(":"))).size).toBe(12);
    expect(points[0]).toEqual([-12, -5]);
    expect(points.at(-1)).toEqual([-3, 1]);
    expect(field.sample(4).contributors).toBe(12);
    expect(field.surfaceDigest).toBe(sampler.digest);
    expect(sampler.heightMm(-20, 12)).toBe(outside);
  });

  it("bounds work before sampling and preserves unknown evidence or explicit diagnostics", () => {
    const w = grid(4, 3),
      ports = [port("exit", 0, 0)],
      calls: unknown[][] = [];
    let reads = 0;
    const missing: DrainageSurface = {
      frame,
      digest,
      heightMm: () => {
        reads++;
        return undefined;
      },
    };
    expect(DrainageField.plan(missing, w, ports, { maxCells: 11 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Cells",
    });
    expect(DrainageField.plan(missing, w, ports, { maxNeighborVisits: 33 })).toEqual({
      kind: "BudgetExceeded",
      reason: "NeighborVisits",
    });
    expect(DrainageField.plan(missing, w, [])).toEqual({
      kind: "Unknown",
      reason: "NoDeclaredOutlet",
    });
    expect(reads).toBe(0);
    expect(DrainageField.plan(missing, w, ports, { maxCells: 12, maxNeighborVisits: 34 })).toEqual({
      kind: "Unknown",
      reason: "MissingTerrain",
    });
    expect(reads).toBe(1);
    const flat = source(Array<number>(12).fill(-7), w);
    routed(
      DrainageField.plan(flat, w, ports, {
        observe: () => ({
          finish: (...args) => {
            calls.push(args);
          },
        }),
      }),
    );
    expect(calls).toEqual([
      ["ok", "Routed", { "scenurgy.hydrology.cells": 12, "scenurgy.hydrology.outlets": 1 }],
    ]);
    routed(
      DrainageField.plan(flat, w, ports, {
        observe: () => {
          throw new Error("offline");
        },
      }),
    );
    for (const bad of [[...ports, ...ports], [port("bad", 1, 1)], [...ports, port("exit", 3, 2)]]) {
      expect(() => DrainageField.plan(flat, w, bad)).toThrow();
    }
    expect(() => DrainageField.plan({ ...flat, digest: "unverified" }, w, ports)).toThrow();
    expect(() => DrainageField.plan({ ...flat, heightMm: () => Infinity }, w, ports)).toThrow();
    expect(() =>
      DrainageField.plan(flat, { ...w, originXM: Number.MAX_SAFE_INTEGER }, ports),
    ).toThrow();
  });
});
