import { expect } from "vitest";
import { type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  buildFrontierBlock,
  verifyFrontierStock,
  supportsFrontierArms,
  supportsDryApproaches,
  frontierPacketBytes,
  densePageBytes,
  frontierLane,
  type FrontierPort,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { corners } from "./street-lanes";

function switches(p: FrontierPort, first: number, last: number, seed: number) {
  let turns = 0,
    loops = 0;
  let previous = frontierLane(p, first - 1, seed);
  for (let d = first; d <= last; d++) {
    const [lo, hi] = frontierLane(p, d, seed);
    if (lo !== hi) turns++;
    // A 2×2 cycle of axial stations requires two common cross coordinates.
    if (Math.min(hi, previous[1]) > Math.max(lo, previous[0])) loops++;
    previous = [lo, hi];
  }
  return { turns, loops };
}

// Inspect both native halves of a cut. The renderer may subdivide a surface,
// but neither the edge stone nor a walkway can be replaced with a lane.
function crossSection(mesh: SiteGeometry, pitch: number, x: number, cz: number, height: number) {
  const half = pitch * 0.247,
    outer = half + 0.12;
  const sets = { path: new Set<number>(), kerb: new Set<number>(), walk: new Set<number>() };
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== null) continue;
      const band =
        part.part === "path"
          ? "path"
          : part.part.startsWith("street.kerb.")
            ? "kerb"
            : part.part.startsWith("street.walk.")
              ? "walk"
              : undefined;
      if (!band) continue;
      for (const [u, y, z] of corners(batch, part)) {
        if (Math.abs(u - x) > 1e-5 || Math.abs(z - cz) > pitch / 2 + 1e-5) continue;
        expect(y).toBeCloseTo(height, 5);
        sets[band].add(Math.round((z - cz) * 1e4));
      }
    }
  const edges = (a: number, b: number) => [-b, -a, a, b].map((v) => Math.round(v * 1e4));
  expect([...sets.path].sort((a, b) => a - b)).toEqual(
    [-half, 0, half].map((v) => Math.round(v * 1e4)),
  );
  expect([...sets.kerb].sort((a, b) => a - b)).toEqual(edges(half, outer));
  expect([...sets.walk].sort((a, b) => a - b)).toEqual(edges(outer, pitch / 2));
}

/** @param old - Unaligned control. @param field - One reissued alignment.
 * @param p - Live outlet extracted from this cold source. @returns Measured
 * turn stations, closed adjacent loops and full material cuts on both LODs. */
export async function inspectPublicLead(old: SiteFrontier, field: SiteFrontier, p: FrontierPort) {
  const original = old.ports.find((t) => t.id === p.id);
  if (!original || !p.lead || !p.out[0]) throw Error("Missing projected public outlet");
  const [first, last] = p.lead,
    seed = field.plan.seed,
    pitch = field.plan.cellSize;
  expect(old.plan.seed).toBe(seed);
  const before = switches(original, first, last, seed),
    after = switches(p, first, last, seed);
  const x = (d: number) => p.at[0] + d * p.out[0],
    z = p.at[1];
  // Tapers fit inside the commissioning window. No outside station may
  // move, even beyond a page seam or well beyond both visible districts.
  for (const d of [2, first - 2, first - 1, first, last, last + 1, last + 2, last + 49, 100007]) {
    expect(frontierLane(p, d, seed)).toEqual(frontierLane(original, d, seed));
    for (let c = z - 3; c <= z + 3; c++) expect(field.sample(x(d), c)).toEqual(old.sample(x(d), c));
  }
  const cuts = new Map<number, number[]>();
  const side = frontierSide;
  for (let d = first - 1; d <= last + 1; d++) {
    const page = Math.floor(x(d) / side),
      next = Math.floor(x(d + 1) / side);
    const row = cuts.get(page) ?? [];
    cuts.set(page, row);
    if (d < first + 4 || d > last - 4) continue;
    expect(frontierLane(p, d, seed)).toEqual([z, z]);
    if (d === last - 4 || next === page) continue;
    const faces = cuts.get(next) ?? [];
    cuts.set(next, faces);
    row.push(p.out[0]);
    faces.push(-p.out[0]);
  }
  let edges = 0,
    torn = false;
  for (const [i, sides] of cuts) {
    const j = Math.floor(z / side),
      page: Cell = [i, j];
    const cz = (z - (j * side + (side - 1) / 2)) * pitch;
    const profile = (mesh: SiteGeometry) =>
      mesh.batches.flatMap((b) =>
        b.parts
          .filter((q) => q.owner === null && (q.part === "path" || q.part.startsWith("street.")))
          .map((q) => [q.part, b.material, corners(b, q)]),
      );
    const near = buildFrontierBlock(field, page).geometry;
    if (!near) throw Error("Missing near contact page");
    // Compare the actual outside stations, not only the guide that
    // reaches the join. Preserve arm topology, pavement and material.
    for (const d of [first - 1, last + 1]) {
      if (Math.floor(x(d) / side) !== i) continue;
      const cx = (x(d) - (i * side + (side - 1) / 2)) * pitch;
      function cut(mesh: SiteGeometry) {
        const faces: string[] = [];
        for (const b of mesh.batches)
          for (const part of b.parts) {
            if (part.owner !== null || !(part.part === "path" || part.part.startsWith("street.")))
              continue;
            const vertices = corners(b, part);
            for (let k = 0; k < vertices.length; k += 3) {
              const tri = vertices.slice(k, k + 3);
              if (tri.every(([u]) => Math.abs(u - cx) <= pitch / 2 + 1e-5))
                faces.push(JSON.stringify([b.material, part.part, tri]));
            }
          }
        return faces.sort();
      }
      const native = buildFrontierBlock(old, page).geometry;
      if (!native) throw Error("Missing outside pavement");
      const expected = cut(native);
      expect(expected.length).toBeGreaterThan(2);
      expect(cut(near)).toEqual(expected);
    }
    for (const detail of ["near", "far"] as const) {
      const mesh = detail === "near" ? near : buildFrontierBlock(field, page, detail).geometry;
      if (!mesh) throw Error("No native public approach");
      expect(frontierPacketBytes(mesh)).toBeLessThan(densePageBytes);
      if (detail === "near") expect(supportsFrontierArms(field, page, mesh)).toBe(true);
      else expect(profile(mesh)).toEqual(profile(near));
      for (const sign of sides)
        crossSection(mesh, pitch, (sign * side * pitch) / 2, cz, p.y + 0.045);
      if (detail === "far") continue;
      edges += sides.length;
      expect(verifyFrontierStock(field, page, mesh)).toBe(true);
      const native = await readSiteSurfaces(
        mesh,
        { placed: field.growth?.plots(page).map((q) => q.item) ?? [], size: side, cellSize: pitch },
        new AbortController().signal,
      );
      const floor = native?.contacts.find((c) => c.owner === null);
      if (!floor) throw Error("Missing independent ground");
      expect(supportsDryApproaches(field, mesh, floor, page)).toBe(true);
      if (!torn && sides.length) {
        const renamed = {
          ...mesh,
          batches: mesh.batches.map((b) => ({
            ...b,
            parts: b.parts.map((q) =>
              q.part.startsWith("street.kerb.") ? { ...q, part: "path" } : q,
            ),
          })),
        };
        expect(supportsDryApproaches(field, renamed, floor, page)).toBe(false);
        const positions = floor.positions.slice();
        for (let k = 1; k < positions.length; k += 3) positions[k] = Number(positions[k]) + 0.04;
        expect(supportsDryApproaches(field, mesh, { ...floor, positions }, page)).toBe(false);
        torn = true;
      }
    }
  }
  expect(torn).toBe(true);
  expect(edges % 2).toBe(0);
  expect(edges).toBeGreaterThan(2);
  expect(after.turns).toBeLessThan(before.turns);
  expect(after.loops).toBe(0);
  return { before, after, seams: edges / 2 };
}

/** @returns Count of crossed outlet cases, without manufacturing a World.
 * Endpoints can already touch two old arms. Neither can regress, and no
 * new two-by-two loop may appear in either transition or the interior. */
export function auditLeadDraws() {
  const headings: readonly Cell[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let cases = 0;
  for (const out of headings)
    for (const swing of [0, 1, 2])
      for (let seed = 0; seed < 96; seed++) {
        const base: FrontierPort = { id: "test", kind: "road", at: [11, 11], y: 0, out, swing };
        const first = 3 + (seed % 29),
          last = first + (seed % 3 === 0 ? 10 : seed % 3 === 1 ? 11 : 128);
        const p = { ...base, lead: [first, last] as const };
        let previous = frontierLane(base, first, seed);
        for (let d = first - 1; d <= last + 1; d++) {
          const row = frontierLane(p, d, seed);
          if (d <= first || d >= last) {
            const old = frontierLane(base, d, seed);
            if (row[0] !== old[0] || row[1] !== old[1]) throw Error("Changed original public cut");
          }
          if (
            d > first &&
            d <= last &&
            Math.min(previous[1], row[1]) !== Math.max(previous[0], row[0])
          )
            throw Error("Gap or doubled contact between adjacent stations");
          if (d >= first + 4 && d <= last - 4 && (row[0] !== 11 || row[1] !== 11))
            throw Error("Departed straight public axis");
          previous = row;
        }
        cases++;
      }
  return cases;
}
