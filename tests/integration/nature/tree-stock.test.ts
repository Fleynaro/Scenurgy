import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { GeometryBatch, GeometryReport, SurfaceRange } from "@scenurgy/asset-sdk";
import { canonicalJson } from "@scenurgy/contracts";
import {
  prepareCanopy,
  canopyGeometry,
  growthAt,
  treeSpecies,
  stockRadius,
} from "@scenurgy/nature-pack/landscape";

const catalog = "2".repeat(64);

/** @param g - Transferred stock batch, in real metres.
 * @returns An independent set of geometric witnesses. Winding, component
 * closure and signed volume are tested per slot, not over the grove in sum.
 * An inside-out leaf must fail even when most of the tree is outward. */
function shells(g: GeometryBatch) {
  const { indices: t, positions: p } = g;
  return g.surfaces.map((range) => {
    const edges = new Set<number>(),
      vertices = new Set<number>();
    let volume = 0;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
      const a = Number(t[i]) * 3,
        b = Number(t[i + 1]) * 3,
        c = Number(t[i + 2]) * 3;
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        vertices.add(u);
        const forward = u * p.length + v;
        if (edges.has(forward)) throw Error("Duplicate directed edge");
        edges.add(forward);
      }
      const x = (n: number) => Number(p[n]),
        y = (n: number) => Number(p[n + 1]),
        z = (n: number) => Number(p[n + 2]);
      volume +=
        x(a) * (y(b) * z(c) - z(b) * y(c)) +
        y(a) * (z(b) * x(c) - x(b) * z(c)) +
        z(a) * (x(b) * y(c) - y(b) * x(c));
    }
    for (const pair of edges)
      if (!edges.has((pair % p.length) * p.length + Math.floor(pair / p.length)))
        throw Error("Unsealed tree");
    if (!(volume > 0)) throw Error("Inverted or flat tree surface");
    return { range, vertices: [...vertices] };
  });
}

/** @param g - Same stock as the independent closure checks.
 * @returns Height crossings from a vertical or oblique line, farthest to
 * nearest in +Y. The irrational-looking offsets deliberately avoid the
 * shared vertical axis of several caps; no renderer, normals or slots are
 * used to infer whether a point lies inside. */
function lines(g: GeometryBatch) {
  const { indices: t, positions: p } = g;
  return (x: number, z: number, oblique: boolean, only?: SurfaceRange) => {
    const hits: { y: number; range: SurfaceRange }[] = [];
    for (const range of only ? [only] : g.surfaces) {
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = Number(t[i]) * 3,
          b = Number(t[i + 1]) * 3,
          c = Number(t[i + 2]) * 3;
        const u = (k: number) => Number(p[k]) + (oblique ? 0.147622 * Number(p[k + 1]) : 0) - x;
        const v = (k: number) => Number(p[k + 2]) - (oblique ? 0.35133 * Number(p[k + 1]) : 0) - z;
        const cross = (i: number, j: number) => v(i) * u(j) - u(i) * v(j);
        const wa = cross(b, c),
          wb = cross(c, a),
          wc = cross(a, b);
        if ((wa > 0 && wb > 0 && wc > 0) || (wa < 0 && wb < 0 && wc < 0)) {
          const y =
            (wa * Number(p[a + 1]) + wb * Number(p[b + 1]) + wc * Number(p[c + 1])) /
            (wa + wb + wc);
          hits.push({ y, range });
        }
      }
    }
    return hits.sort((a, b) => b.y - a.y);
  };
}

/** @param g - One actually requested representation. Every closed lobe
 * after the root must overlap the union connected to the stem so far.
 * A touch or projected silhouette alone is not a witness. */
function connected(g: GeometryBatch) {
  const p = g.positions,
    ray = lines(g);
  const contains = (k: number, r: SurfaceRange) => {
    const y = Number(p[k + 1]);
    return (
      ray(Number(p[k]) + 0.147622 * y, Number(p[k + 2]) - 0.35133 * y, true, r).filter(
        (hit) => hit.y > y,
      ).length %
        2 ===
      1
    );
  };
  const groups = shells(g);
  for (const [i, b] of groups.entries()) {
    if (!i) continue;
    if (
      !groups
        .slice(0, i)
        .some(
          (a) =>
            b.vertices.some((k) => contains(k, a.range)) ||
            a.vertices.some((k) => contains(k, b.range)),
        )
    )
      throw Error("Disconnected " + b.range.slot);
  }
}

it.each(treeSpecies)(
  "builds three bounded, closed and independently connected %s tiers",
  async (species) => {
    const recipe = await prepareCanopy(species, catalog);
    const c = recipe.construction;
    expect(c.supports).toEqual([]);
    expect(c.colliders).toEqual([]);
    expect(c.lods).toHaveLength(3);
    expect(c.attachments[0]).toMatchObject({
      id: "root",
      required: true,
      pose: { position: [0, 0, 0] },
    });
    const numbers: GeometryReport[] = [];
    for (const level of [0, 1, 2] as const) {
      const g = canopyGeometry(species, level),
        replay = canopyGeometry(species, level);
      const output = { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] } as const;
      const report = validateBuiltAsset(recipe, output);
      const bytes = [g.positions, g.normals, g.colors, g.indices].reduce(
        (n, a) => n + (a?.byteLength ?? 0),
        0,
      );
      expect(report.bytes).toBe(bytes);
      expect(g.positions.buffer).not.toBe(replay.positions.buffer);
      expect(g).toEqual(replay);
      const slots = new Set(g.surfaces.map((s) => s.slot));
      expect(slots).toEqual(new Set(c.lods[level]?.exactParts));
      expect(c.lods[level]?.ports).toEqual(["root"]);
      expect(g.surfaces.length).toBe(slots.size);
      expect(slots.size).toBeLessThan(225);
      expect(canonicalJson(g.surfaces).length).toBeLessThan(14000);
      for (let k = 0; k < g.positions.length; k += 3) {
        const r = Math.hypot(Number(g.positions[k]), Number(g.positions[k + 2]));
        if (r > stockRadius * 4.4 || (Number(g.positions[k + 1]) <= 0 && r > stockRadius))
          throw Error("Escaped dry clearance");
      }
      connected(g);
      // The terminal bud itself can be exposed from above. Sweep a thin
      // ring through the trunk instead of assuming a closed overhead lid.
      // Palm has the thinnest base: even its four-ray inradius, minus
      // the bend at the embedded base, exceeds the 85 mm test radius.
      const ray = lines(g);
      const covered = Array.from({ length: 19 }, (_, i) => {
        const a = (2 * Math.PI * (i + 0.37)) / 19;
        const column = ray(0.085 * Math.cos(a), 0.085 * Math.sin(a), false);
        const front = column[0];
        if (!front || !column.some((hit) => hit.range.slot === "stem")) throw Error("Missed trunk");
        return /^(spray|tip|left|right)-/u.test(front.range.slot);
      });
      expect(covered.filter(Boolean).length).toBeGreaterThan(4);
      expect(lines(g)(2.12, -0.12, false)).toEqual([]);
      expect(() => validateBuiltAsset(recipe, output, { maxBytes: bytes - 1 })).toThrow();
      const previous = numbers.at(-1);
      if (previous) {
        expect(report.triangles).toBeLessThan(previous.triangles * 0.58);
        expect(report.vertices).toBeLessThan(previous.vertices * 0.66);
        expect(report.bytes).toBeLessThan(previous.bytes * 0.66);
      }
      numbers.push(report);
    }
  },
  15000,
);

it("shifts species and vigour continuously without using a resident index or accepting a malformed climate", async () => {
  const stock = await Promise.all(treeSpecies.map((species) => prepareCanopy(species, catalog)));
  expect(new Set(stock.map((s) => s.digest)).size).toBe(treeSpecies.length);
  expect((await prepareCanopy("oak", "3".repeat(64))).digest).not.toBe(stock[1]?.digest);
  const hot = { temperature: 0.94, moisture: 0.99, saturation: 0.33 };
  expect(growthAt(hot, 101).species).toBe("palm");
  expect(growthAt({ ...hot, temperature: 0.18 }, 101).species).toBe("spruce");
  const dry = growthAt({ ...hot, moisture: 0.22 }, 101);
  expect(dry.species).toBe("oak");
  expect(dry.vigour).toBeLessThan(growthAt(hot, 101).vigour);
  const mix = Array.from(
    { length: 128 },
    (_, i) => growthAt({ ...hot, temperature: 0.715 }, i).species,
  );
  expect(new Set(mix)).toEqual(new Set(["palm", "oak"]));
  expect(() => growthAt({ ...hot, moisture: NaN }, 101)).toThrow();
  expect(() => growthAt(hot, -1)).toThrow();
});
