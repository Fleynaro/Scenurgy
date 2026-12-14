import { expect } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
const epsilon = 1e-5;
type Vertex = readonly [number, number, number];

/** Decode physical lips from referenced face edges, without asking the curve
 * constructor for any dimensions or using a matching transfer as its oracle. */
function crossSection(mesh: SiteGeometry, station: Cell, forward: Cell) {
  const [x, z] = station,
    [dx, dz] = forward,
    [px, pz] = pageOf(station);
  const pitch = mesh.coverage.cellSize,
    rim = pitch / 2;
  const a = (x - px * frontierSide - frontierSide / 2 + 0.5) * pitch,
    b = (z - pz * frontierSide - frontierSide / 2 + 0.5) * pitch;
  const bands: Cell[] = [];
  let slant = false,
    cut: Vertex | undefined;
  for (const batch of mesh.batches) {
    if (batch.material !== "stone") continue;
    for (const run of batch.parts) {
      if (run.owner !== null || (run.part !== "path" && !run.part.startsWith("street."))) continue;
      const vertices: { point: Vertex; u: number; v: number }[] = [];
      for (let i = run.firstFace * 3; i < 3 * (run.firstFace + run.faceCount); i++) {
        const k = 3 * Number(batch.indices[i]);
        const point: Vertex = [
          Number(batch.positions[k]),
          Number(batch.positions[k + 1]),
          Number(batch.positions[k + 2]),
        ];
        const u = (point[0] - a) * dz - (point[2] - b) * dx,
          v = (point[0] - a) * dx + (point[2] - b) * dz;
        vertices.push({ point, u, v });
      }
      // Only triangles in this exact cell count. A duplicated border vertex
      // from a perpendicular section may meet a point, never certify a span.
      for (let i = 0; i < vertices.length; i += 3) {
        const tri = vertices.slice(i, i + 3);
        if (tri.some((p) => Math.max(Math.abs(p.u), Math.abs(p.v)) > rim + epsilon)) continue;
        for (const p of tri)
          for (const q of tri) {
            const du = Math.abs(p.u - q.u),
              dv = Math.abs(p.v - q.v);
            if (run.part.startsWith("street.bend.lane.") && du > 0.1 && Math.abs(du - dv) < epsilon)
              slant = true;
          }
        const face = tri.filter((p) => Math.abs(rim - p.v) < epsilon).sort((s, t) => s.u - t.u);
        const [left, right] = face;
        if (!left || !right) continue;
        expect(right.u - left.u).toBeGreaterThan(0.1);
        bands.push([left.u, right.u]);
        // At both half-lanes the first actual longitudinal edges, not a
        // fitted average or a metadata tangent, must be normal to this lip.
        if (Math.abs(left.u) < epsilon || Math.abs(right.u) < epsilon) {
          for (const p of [left, right]) {
            expect(
              vertices.some(
                (q) =>
                  Math.abs(p.u - q.u) < epsilon &&
                  Math.abs(p.point[1] - q.point[1]) < epsilon &&
                  q.v < rim - 0.05 &&
                  q.v > 0,
              ),
            ).toBe(true);
            if (Math.abs(p.u) < epsilon) cut = p.point;
          }
        }
      }
    }
  }
  if (!cut) throw Error("No measured centre seam");
  return { bands: bands.sort((s, t) => s[0] - t[0]), slant, cut };
}

/** @param field - Independently reopened signed Standard case.
 * @param bend - Measured turn station; @param direction - Toward another page.
 * Neither page is needed in memory while the other one's geometry is issued. */
export async function inspectBend(field: SiteFrontier, bend: Cell, direction: Cell) {
  const peer: Cell = [bend[0] + direction[0], bend[1] + direction[1]];
  const page = pageOf(bend),
    other = pageOf(peer);
  expect(page).not.toEqual(other);
  async function load(at: Cell) {
    const mesh = buildFrontierBlock(field, at).geometry;
    if (!mesh || !verifyFrontierStock(field, at, mesh)) throw Error("Missing signed street");
    expect(supportsFrontierArms(field, at, mesh)).toBe(true);
    const cooked = await readSiteSurfaces(
      mesh,
      {
        placed: field.growth?.plots(at).map((p) => p.item) ?? [],
        cellSize: field.plan.cellSize,
        size: frontierSide,
      },
      new AbortController().signal,
    );
    const solid = cooked?.contacts.find((c) => c.owner === null);
    if (!solid || !supportsDryApproaches(field, mesh, solid, at))
      throw Error("Missing signed bearing");
    return { mesh, solid };
  }
  const { mesh: far } = await load(other);
  const { mesh, solid } = await load(page);
  const near = crossSection(mesh, bend, direction),
    across = crossSection(far, peer, [-direction[0], -direction[1]]);
  expect(near.slant).toBe(true);
  const half = 0.247 * field.plan.cellSize,
    rim = 0.5 * field.plan.cellSize;
  const cuts = [-rim, -half - 0.12, -half, 0, half, half + 0.12, rim];
  for (const edge of [near, across]) {
    expect(edge.bands).toHaveLength(6);
    for (const [i, range] of edge.bands.entries()) {
      expect(range[0]).toBeCloseTo(Number(cuts[i]), 4);
      expect(range[1]).toBeCloseTo(Number(cuts[i + 1]), 4);
    }
  }
  for (const c of [0, 2] as const) {
    const axis = c === 0 ? 0 : 1;
    expect(near.cut[c] - across.cut[c]).toBeCloseTo(
      (other[axis] - page[axis]) * frontierSide * field.plan.cellSize,
      4,
    );
  }
  expect(near.cut[1]).toBe(across.cut[1]);
  // Break only this page at its measured shared cut. The opposite page
  // and all of the original signatures remain intact.
  function tear(input: Float32Array) {
    const out = input.slice();
    for (let k = 0; k < out.length; k += 3)
      if (out[k] === near.cut[0] && out[k + 1] === near.cut[1] && out[k + 2] === near.cut[2])
        out[k + 1] = near.cut[1] + 0.04;
    return out;
  }
  const torn = {
    ...mesh,
    batches: mesh.batches.map((b) => ({ ...b, positions: tear(b.positions) })),
  };
  expect(supportsDryApproaches(field, torn, solid, page)).toBe(false);
  expect(
    supportsDryApproaches(field, mesh, { ...solid, positions: tear(solid.positions) }, page),
  ).toBe(false);
  const restored = buildFrontierBlock(field, page).geometry;
  expect(restored?.batches.map((b) => b.positions)).toEqual(mesh.batches.map((b) => b.positions));
}
