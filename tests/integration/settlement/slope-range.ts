import { createHash } from "node:crypto";
import { type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierSide,
  frontierPacketBytes,
} from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import { expect } from "vitest";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import type { survey } from "./forest-work";
import { substrate } from "./contour-measure";
import { fingerprint } from "./wet-rim";
import { projection, surveyFoliage } from "./slope-evidence";

type Page = { mesh: SiteGeometry; offset: Cell };
type Trial = Awaited<ReturnType<typeof survey>>;

/** @param old - 1.9 geometry. @param next - 1.10 geometry, same owner.
 * Check all non-botanical bytes and the true stem centres. Reconstructing
 * each centre from two radial normals introduces only Float32 roundoff. */
export function preserved(old: SiteGeometry, next: SiteGeometry) {
  const a = substrate(old),
    b = substrate(next);
  expect([b.ground, b.fixed, b.feet.size]).toEqual([a.ground, a.fixed, a.feet.size]);
  for (const [key, point] of a.feet) {
    const follow = b.feet.get(key);
    if (!follow || point.y !== follow.y || point.subtract(follow).length() > 0.00003)
      throw Error("Altered station support: " + key);
  }
  return b;
}

/** @param page - Signed near or far geometry.
 * @param axis - Coordinate held fixed at the shared block cut.
 * @param high - Last owned station boundary, rather than the first.
 * @param pitch - Physical owner scale.
 * @returns Ordered interface including fractional bank vertices, exposed
 * elevation, incident material, and wet membership. Work in block-local
 * coordinates even when the page is hundreds of kilometres from the start. */
function edges(page: Page, axis: 0 | 1, high: boolean, pitch: number) {
  const target = (high ? 4.5 : -3.5) * pitch,
    other = axis === 0 ? 1 : 0;
  const rim: [number, number, number, number, boolean][] = [];
  for (const b of page.mesh.batches)
    for (const p of b.parts) {
      if (p.owner || !["ground", "bank", "water", "shallows", "cascade"].includes(p.part)) continue;
      const q = (i: number, k: number) => Number(b.positions[3 * Number(b.indices[i]) + k]);
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const j = i % 3 === 2 ? i - 2 : i + 1;
        if (
          Math.abs(q(i, 2 * axis) - target) > pitch * 1e-6 ||
          Math.abs(q(j, 2 * axis) - target) > pitch * 1e-6
        )
          continue;
        const a = q(i, 2 * other),
          z = q(j, 2 * other);
        if (a !== z)
          rim.push(
            a < z
              ? [a, z, q(i, 1), q(j, 1), b.material === "water"]
              : [z, a, q(j, 1), q(i, 1), b.material === "water"],
          );
      }
    }
  return rim.sort((a, b) => a[0] - b[0]);
}

/** @param pages - Row-major 5x5 field of actual neighbour packets.
 * @param pitch - Station scale. @returns Checked adjoining wet intervals,
 * including straight channels with intentionally fixed bearings. */
export function wetJoins(pages: Page[], pitch: number) {
  if (pages.length !== 25) throw Error("Partial signed window");
  let wet = 0;
  for (const [k, page] of pages.entries())
    for (const n of [0, 1] as const) {
      const other = n === 0 ? (k % 5 === 4 ? undefined : pages[k + 1]) : pages[k + 5];
      if (!other) continue;
      const a = edges(page, n, true, pitch),
        b = edges(other, n, false, pitch);
      // Clipping may split a straight incident side at extra dry samples.
      // Equality at every endpoint in the union is sufficient for affine
      // intervals; the wet classification must also hold throughout each one.
      const cuts = [...new Set([...a, ...b].flatMap((v) => [v[0], v[1]]))].sort((u, v) => u - v);
      if (
        Math.abs(Number(cuts.at(0)) + 3.5 * pitch) > 1e-5 ||
        Math.abs(Number(cuts.at(-1)) - 4.5 * pitch) > 1e-5
      )
        throw Error("Partial seam");
      for (let i = 1; i < cuts.length; i++) {
        const x = Number(cuts[i - 1]),
          z = Number(cuts[i]);
        const match = (list: typeof a) => {
          const full = list.filter(([u, v]) => u <= x && z <= v);
          if (full.length !== 1 || !full[0]) throw Error("Open or doubled rim");
          const [u, v, y, h, water] = full[0],
            sample = (t: number) => y + ((t - u) * (h - y)) / (v - u);
          return { left: sample(x), right: sample(z), water };
        };
        const l = match(a),
          r = match(b);
        const error = Math.max(Math.abs(l.left - r.left), Math.abs(l.right - r.right));
        if (l.water !== r.water || error > 1e-5)
          throw Error("Open seam " + [k, n, i, error, x, z, l.water, r.water].join(":"));
        if (l.water) wet++;
      }
    }
  return wet;
}

/** @param pages - 5×5 row-major signed field. @param axis - Flow axis.
 * @param pitch - Physical station scale.
 * @returns Width and lateral drift from rendered water cuts; the source
 * guide is deliberately unavailable to this independent observer. */
export function joins(pages: Page[], axis: 0 | 1, pitch: number) {
  const wet = wetJoins(pages, pitch);
  const top = projection(pages, pitch),
    widths = new Set<number>(),
    centres = new Set<number>();
  for (let row = -15; row <= 15; ++row) {
    let count = 0,
      moment = 0;
    for (let i = -96; i <= 96; i++) {
      const u = ((i + 0.311) * pitch) / 8,
        v = (row + 0.125) * pitch;
      const hit = axis === 0 ? top(v, u) : top(u, v);
      if (!hit) throw Error("Missing signed surface " + [u, v].join(":"));
      if (hit.part === "water" || hit.part === "shallows" || hit.part === "cascade") {
        count++;
        moment += i;
      }
    }
    if (!count) throw Error("Lost channel at " + String(row));
    widths.add(count);
    centres.add(Math.round(moment / count));
  }
  expect(wet).toBeGreaterThan(0);
  expect(widths.size).toBeGreaterThan(1);
  expect(centres.size).toBeGreaterThan(1);
  return { wet, widths: widths.size, centres: centres.size };
}

/** @param current - Fresh opt-in cold world.
 * @param prior - Same constraints under the prior lock.
 * @returns Actual transported neighbouring field, both geometry tiers and
 * archived digest. No intervening pages are created. */
export async function range(current: Trial, prior: Trial) {
  const { plan, request, kit } = current,
    pitch = plan.cellSize;
  const source = planSiteFrontier(request, plan, kit.stock, kit),
    before = planSiteFrontier(prior.request, prior.plan, prior.kit.stock, prior.kit);
  if (source.kind !== "Planned" || before.kind !== "Planned") throw Error("Missing signed source");
  const port = source.ports.find((p) => p.kind === "river");
  if (!port) throw Error("Missing water continuation");
  const depth = 79037,
    axis = port.out[0] ? 0 : 1;
  const cx = Math.floor((port.at[0] + depth * port.out[0]) / frontierSide),
    cz = Math.floor((port.at[1] + depth * port.out[1]) / frontierSide);
  expect(depth * pitch).toBeGreaterThan(260000);
  const log = new Telemetry("test.crown", false),
    span = log.start("range"),
    worker = transport(log, kit),
    signal = new AbortController().signal;
  const hash = createHash("sha256");
  let peak = 0,
    ok = false;
  try {
    const read = await openFrontierReader(
      worker.pool,
      request,
      source,
      log,
      log.inject(span),
      kit.metadata.lock,
    );
    const near: Page[] = [],
      far: Page[] = [],
      old: Page[] = [];
    for (let j = -2; j <= 2; ++j)
      for (let i = -2; i <= 2; ++i) {
        const cell: Cell = [cx + i, cz + j],
          offset: Cell = [i * frontierSide * pitch, j * frontierSide * pitch];
        const next = (await read(cell, signal)).geometry,
          coarse = buildFrontierBlock(source, cell, "far").geometry,
          archived = buildFrontierBlock(before, cell).geometry,
          distant = buildFrontierBlock(before, cell, "far").geometry;
        if (!archived || !distant || !coarse || !next) throw Error("Missing signed page");
        const a = preserved(archived, next),
          b = preserved(distant, coarse);
        expect(a.ground).toBe(b.ground);
        const support = await readSiteSurfaces(
          next,
          { size: frontierSide, cellSize: pitch, placed: [] },
          signal,
        );
        if (!support) throw Error("Missing signed contact");
        peak = Math.max(
          peak,
          frontierPacketBytes(next) +
            support.contacts.reduce((s, c) => s + c.positions.byteLength + c.indices.byteLength, 0),
        );
        hash.update(fingerprint(archived)).update(fingerprint(distant));
        near.push({ mesh: next, offset });
        far.push({ mesh: coarse, offset });
        old.push({ mesh: archived, offset });
      }
    const stats = joins(near, axis, pitch);
    expect(joins(far, axis, pitch)).toEqual(stats);
    // The outer ring supplies support for the first signed row and column
    // of the nine measured pages; never omit an uncovered vertex.
    const assess = (pages: Page[]) =>
      surveyFoliage(
        pages,
        pitch,
        pages.filter((_, k) => k % 5 >= 1 && k % 5 <= 3 && k >= 5 && k < 20),
      );
    const records = assess(near),
      low = assess(far),
      previous = assess(old);
    const affected = [...previous.values()].filter((v) => v.low < -0.05).length;
    expect(affected).toBeGreaterThan(10);
    for (const [key, v] of records) {
      const other = low.get(key);
      if (
        v.buried ||
        other?.buried !== 0 ||
        other.form !== v.form ||
        v.form !== previous.get(key)?.form
      )
        throw Error("Lost or buried tree: " + key);
    }
    expect(records.size).toBe(previous.size);
    expect(low.size).toBe(records.size);
    expect(peak).toBeLessThanOrEqual(1536 * 1024);
    expect(worker.detached()).toBe(true);
    ok = true;
    return { ...stats, affected, count: records.size, peak, archived: hash.digest("hex") };
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}
