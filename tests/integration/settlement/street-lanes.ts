import { expect } from "vitest";
import { sitePartAtFace, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  frontierPacketBytes,
  densePageBytes,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  type SiteFrontier,
  type BlockStreets,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
type Point = readonly [number, number, number];
type Mesh = SiteGeometry["batches"][number];

export function corners(batch: Mesh, run: Mesh["parts"][number]): Point[] {
  const result: Point[] = [];
  for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
    const v = 3 * Number(batch.indices[i]);
    result.push([
      Number(batch.positions[v]),
      Number(batch.positions[v + 1]),
      Number(batch.positions[v + 2]),
    ]);
  }
  return result;
}

/** @param field - Reopened worker-independent world. @param route - One bounded signed graph.
 * @param axis - Survey direction. @param lane - Original width requested in metres.
 * Derive actual station widths in the test, not from the implementation's
 * cross-section helper. Include the inlaid half of the divider in each lane.
 * Compare all transverse cuts on both sides of a signed page boundary. */
export async function inspectLanes(
  field: SiteFrontier,
  route: BlockStreets,
  axis: 0 | 1,
  lane: number,
) {
  const pitch = field.plan.cellSize;
  const cross = axis === 0 ? 1 : 0;
  const at = (a: number, c: number): Cell => (axis === 0 ? [a, c] : [c, a]);
  const first = route.rows[0],
    last = route.rows.at(-1);
  if (first === undefined || last === undefined) throw Error("Empty route");
  const byPage = new Map<string, Cell>();
  const expected = new Set<string>();
  for (const c of route.columns)
    for (let a = first; a <= last; a++) {
      const q = at(a, c),
        page = pageOf(q);
      byPage.set(page.join(), page);
      expected.add(q.join());
    }
  let torn = false,
    landings = 0,
    terminals = 0;
  const seams = new Map<string, number[][]>();
  const signal = new AbortController().signal;
  // Read pages backwards; a neighbour's draw must never supply a missing edge.
  for (const page of [...byPage.values()].reverse()) {
    const mesh = buildFrontierBlock(field, page).geometry;
    const far = buildFrontierBlock(field, page, "far").geometry;
    if (!mesh || !far) throw Error("Missing collector geometry");
    expect(frontierPacketBytes(mesh)).toBeLessThan(densePageBytes);
    expect(verifyFrontierStock(field, page, mesh)).toBe(true);
    expect(supportsFrontierArms(field, page, mesh)).toBe(true);
    const support = await readSiteSurfaces(
      mesh,
      {
        placed: field.growth?.plots(page).map((p) => p.item) ?? [],
        cellSize: pitch,
        size: frontierSide,
      },
      signal,
    );
    const ground = support?.contacts.find((c) => c.owner === null);
    if (!ground) throw Error("Missing independent roadway cook");
    expect(supportsDryApproaches(field, mesh, ground, page)).toBe(true);
    const intervals = new Map<string, number[]>();
    const projected = (slice: SiteGeometry) =>
      slice.batches.flatMap((b) =>
        b.parts
          .filter((r) => r.part.startsWith("street.collector."))
          .map((r) => [r.part, corners(b, r)]),
      );
    expect(projected(far)).toEqual(projected(mesh));
    for (const b of mesh.batches)
      for (const run of b.parts) {
        if (!run.part.startsWith("street.collector.")) continue;
        expect(run.owner).toBeNull();
        expect(b.material).toBe("stone");
        expect(sitePartAtFace(b, run.firstFace)?.part).toBe(run.part);
        const [, , i, k, kind, side, sub] = run.part.split(".");
        const q: Cell = [Number(i), Number(k)],
          points = corners(b, run);
        const a = q[axis],
          c = q[cross];
        const origin = (d: 0 | 1) =>
          (q[d] - 0.5 * (frontierSide - 1) - page[d] * frontierSide) * pitch;
        const u = (p: Point) => p[cross === 0 ? 0 : 2] - origin(cross);
        const v = (p: Point) => p[axis === 0 ? 0 : 2] - origin(axis);
        expect(
          points.every(
            (p) =>
              Math.abs(u(p)) <= pitch / 2 + 1e-5 &&
              Math.abs(v(p)) <= pitch / 2 + 1e-5 &&
              Math.abs(p[1] - field.sample(...q).y - 0.045) < 1e-5,
          ),
        ).toBe(true);
        if (kind === "landing") landings++;
        if (side === "cap") terminals++;
        if (kind === "lane") {
          const key = [...q, side].join(),
            coords = intervals.get(key) ?? [];
          coords.push(...points.map(u));
          intervals.set(key, coords);
          if (side === "right" && sub === "divider") expected.delete(q.join());
        }
        if (kind === "walk" && sub === "pass") {
          const us = points.map(u);
          expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(pitch / 2 - lane - 0.12, 4);
        }
        if (kind === "kerb" && side !== "cap") {
          const us = points.map(u);
          expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(0.12, 4);
        }
        // Equal cuts at paired page edges are independent of integer origin.
        for (const sign of [-1, 1]) {
          if (a + sign < first || a + sign > last || pageOf(at(a + sign, c))[axis] === page[axis])
            continue;
          const station = [a, c, sign].join();
          const key = [sign === 1 ? a : a - 1, c].join();
          const pair = seams.get(key) ?? [[], []],
            slot = pair[sign === 1 ? 0 : 1];
          if (!slot) throw Error(station);
          for (const p of points)
            if (Math.abs(v(p) - (sign * pitch) / 2) < 1e-5) slot.push(Number(u(p).toFixed(4)));
          seams.set(key, pair);
        }
        if (!torn && kind === "lane" && !sub) {
          const badMesh = (mode: "vertex" | "color" | "label") => {
            const positions = b.positions.slice(),
              colors = b.colors.slice();
            const idx = Number(b.indices[3 * run.firstFace]);
            if (mode === "vertex") positions[idx * 3] = Number(positions[idx * 3]) + 0.04;
            if (mode === "color") colors[idx * 4] = 0.99;
            const parts = b.parts.map((p) =>
              mode === "label" && p === run ? { ...p, part: p.part + ".not-a-lane" } : p,
            );
            return {
              ...mesh,
              batches: mesh.batches.map((cur) =>
                cur === b ? { ...b, positions, colors, parts } : cur,
              ),
            };
          };
          for (const mode of ["vertex", "color", "label"] as const)
            expect(supportsDryApproaches(field, badMesh(mode), ground, page)).toBe(false);
          const positions = ground.positions.slice(),
            corner = points[0];
          if (!corner) throw Error("Missing lane point");
          for (let k = 0; k < positions.length; k += 3)
            if (
              positions[k] === corner[0] &&
              positions[k + 1] === corner[1] &&
              positions[k + 2] === corner[2]
            )
              positions[k + 1] = corner[1] + 0.04;
          expect(supportsDryApproaches(field, mesh, { ...ground, positions }, page)).toBe(false);
          torn = true;
        }
      }
    for (const xs of intervals.values()) {
      expect(xs).toHaveLength(12);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(lane, 4);
    }
  }
  expect(expected.size).toBe(0);
  expect(seams.size).toBeGreaterThan(4);
  for (const [l, r] of seams.values()) {
    const cuts = (s?: number[]) => [...new Set(s)].sort((a, b) => a - b);
    const profile = [
      -pitch / 2,
      -lane - 0.12,
      -lane,
      -0.06,
      0,
      0.06,
      lane,
      lane + 0.12,
      pitch / 2,
    ].map((n) => Number(n.toFixed(4)));
    expect(cuts(l)).toEqual(profile);
    expect(cuts(r)).toEqual(profile);
  }
  expect(torn).toBe(true);
  expect(landings).toBeGreaterThan(0);
  expect(terminals).toBeGreaterThan(0);
  return byPage.size;
}
