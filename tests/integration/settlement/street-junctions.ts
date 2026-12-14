import { expect } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  frontierPacketBytes,
  frontierContactBytes,
  densePageBytes,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  type SiteFrontier,
  type BlockStreets,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { corners } from "./street-lanes";

const page = (q: Cell): Cell => [Math.floor(q[0] / frontierSide), Math.floor(q[1] / frontierSide)];
const snap = (n: number) => Number(n.toFixed(4));
interface Rectangle {
  part: string;
  tint: number;
  lo: Cell;
  hi: Cell;
}
const directions: readonly Cell[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/** @param faces - Indexed station surfaces. @param rim - Half of the pitch, in metres.
 * Verify a disjoint union by sweeping X cuts, not by assuming the builder's
 * list of bands. Equal areas alone do not prove no duplicate or missing panel. */
function occupied(faces: readonly Rectangle[], rim: number) {
  const xs = [...new Set(faces.flatMap((r) => [r.lo[0], r.hi[0]]))].sort((a, b) => a - b);
  if (xs[0] !== -rim || xs.at(-1) !== rim) throw Error("Wrong projected street width");
  for (const x of xs.slice(0, -1)) {
    const slice = faces
      .filter((r) => r.lo[0] <= x && r.hi[0] > x)
      .sort((a, b) => a.lo[1] - b.lo[1]);
    let z = -rim;
    for (const r of slice) {
      if (r.lo[1] !== z || r.hi[1] <= z) throw Error("Gap or overlap on " + r.part);
      z = r.hi[1];
    }
    if (z !== rim) throw Error("Truncated street surface");
  }
}

/** @param field - Independently reopened full district. @param route - Authenticated graph.
 * @param axis - Direction of the longitudinal roads. @param widths - Author's lane widths.
 * @param original - Reopened longitudinal-only version of this same request.
 * Observe the actual motor sockets, display LOD, native grade, crosswalks and
 * trim. Nothing here imports the production panel or route planner. */
export async function inspectJunctions(
  field: SiteFrontier,
  route: BlockStreets,
  axis: 0 | 1,
  widths: Cell,
  original: SiteFrontier,
) {
  const { rows, columns } = route;
  const along = axis,
    across = axis === 0 ? 1 : 0;
  const at = (a: number, c: number): Cell => (axis === 0 ? [a, c] : [c, a]);
  const first = Number(rows[0]),
    last = Number(rows.at(-1)),
    left = Number(columns[0]),
    right = Number(columns.at(-1));
  const pitch = field.plan.cellSize,
    rim = pitch / 2;
  const sites = new Map<string, Cell>();
  for (const c of columns) for (let a = first; a <= last; a++) sites.set(at(a, c).join(), at(a, c));
  for (const a of rows.slice(1, -1))
    for (let c = left; c <= right; c++) sites.set(at(a, c).join(), at(a, c));
  const pages = new Map([...sites.values()].map((q) => [page(q).join(), page(q)]));
  const tiles = new Map<string, Rectangle[]>();
  let negative = false,
    checks = 0,
    peak = 0;
  const read = async (source: SiteFrontier, cell: Cell, mesh: SiteGeometry) => {
    const placed = source.growth?.plots(cell).map((p) => p.item) ?? [];
    const support = await readSiteSurfaces(
      mesh,
      { placed, cellSize: pitch, size: frontierSide },
      new AbortController().signal,
    );
    const contact = support?.contacts.find((c) => c.owner === null);
    if (!contact) throw Error("Missing road contact");
    expect(supportsDryApproaches(source, mesh, contact, cell)).toBe(true);
    const charge = frontierContactBytes(mesh, new Map(placed.map((p) => [p.id, p.y])));
    if (charge === undefined) throw Error("Missing owner grade");
    peak = Math.max(peak, frontierPacketBytes(mesh) + charge);
    return contact;
  };
  for (const cell of [...pages.values()].reverse()) {
    const mesh = buildFrontierBlock(field, cell).geometry;
    const far = buildFrontierBlock(field, cell, "far").geometry;
    if (!mesh || !far) throw Error("No motor page");
    expect(verifyFrontierStock(field, cell, mesh)).toBe(true);
    expect(supportsFrontierArms(field, cell, mesh)).toBe(true);
    const contact = await read(field, cell, mesh);
    const projected = (m: SiteGeometry) =>
      m.batches.flatMap((b) =>
        b.parts
          .filter((p) => p.part.startsWith("street.collector."))
          .map((p) => [p.part, corners(b, p)]),
      );
    expect(projected(far)).toEqual(projected(mesh));
    if (
      !checks &&
      !rows.slice(1, -1).some((r) => Math.floor(r / frontierSide) === cell[axis]) &&
      [first, last].some((r) => Math.floor(r / frontierSide) === cell[axis])
    ) {
      const old = buildFrontierBlock(original, cell).geometry;
      if (!old) throw Error("Missing historical terminal");
      // An unmodified end page includes the actual materials, normals,
      // sidewalk and return geometry as well as native solid indices.
      const prior = await read(original, cell, old);
      expect(mesh).toStrictEqual(old);
      expect(contact).toStrictEqual(prior);
      checks++;
    }
    for (const b of mesh.batches)
      for (const run of b.parts) {
        if (!run.part.startsWith("street.collector.")) continue;
        const [, , x, z] = run.part.split(".");
        const q: Cell = [Number(x), Number(z)],
          id = q.join();
        const points = corners(b, run);
        if (!sites.has(id) || b.material !== "stone" || run.owner !== null || points.length !== 6)
          throw Error("Unadmitted motor triangle");
        if (!points.every((p) => Math.abs(p[1] - field.sample(...q).y - 0.045) < 1e-5))
          throw Error("Different deck grade");
        const u = (d: 0 | 1) => {
          const centre = (q[d] - (cell[d] + 0.5) * frontierSide + 0.5) * pitch;
          return points.map((p) => snap(p[d === 0 ? 0 : 2] - centre));
        };
        const xs = u(0),
          zs = u(1);
        const faces = tiles.get(id) ?? [];
        const tint = Number(b.colors[4 * Number(b.indices[run.firstFace * 3])]);
        faces.push({
          part: run.part,
          tint,
          lo: [Math.min(...xs), Math.min(...zs)],
          hi: [Math.max(...xs), Math.max(...zs)],
        });
        tiles.set(id, faces);
        if (!negative && run.part.includes(".junction.") && run.part.includes(".crossing.lip.")) {
          const positions = b.positions.slice(),
            j = Number(b.indices[3 * run.firstFace]);
          positions[3 * j + 1] = Number(positions[3 * j + 1]) + 0.04;
          const torn = {
            ...mesh,
            batches: mesh.batches.map((k) => (k === b ? { ...k, positions } : k)),
          };
          expect(supportsDryApproaches(field, torn, contact, cell)).toBe(false);
          const cooked = contact.positions.slice(),
            p = points[0];
          if (!p) throw Error("Missing indexed lip point");
          for (let k = 0; k < cooked.length; k += 3)
            if (cooked[k] === p[0] && cooked[k + 1] === p[1] && cooked[k + 2] === p[2])
              cooked[k + 1] = p[1] + 0.04;
          expect(supportsDryApproaches(field, mesh, { ...contact, positions: cooked }, cell)).toBe(
            false,
          );
          negative = true;
        }
      }
  }
  expect(checks).toBe(1);
  expect(negative).toBe(true);
  expect(peak).toBeLessThan(densePageBytes);
  expect(tiles.size).toBe(sites.size);
  for (const parts of tiles.values()) occupied(parts, rim);
  let tees = 0,
    pluses = 0,
    paired = 0;
  for (const a of rows.slice(1, -1))
    for (const c of columns) {
      const pos = at(a, c),
        parts = tiles.get(pos.join());
      const hub = parts?.find((r) => r.part.endsWith(".junction.hub"));
      if (!parts || !hub) throw Error("No shared box");
      expect(hub.lo).toEqual(at(-widths[1], -widths[0]));
      expect(hub.hi).toEqual(at(widths[1], widths[0]));
      expect(
        parts.filter((p) => p.part.endsWith(".walk") && p.part.includes(".corner.")),
      ).toHaveLength(4);
      let count = 0;
      for (const [turn, delta] of directions.entries()) {
        const d = delta[0] !== 0 ? 0 : 1;
        const sign = delta[d];
        const other = d === 0 ? 1 : 0;
        const width = d === along ? widths[0] : widths[1];
        const opposite = d === along ? widths[1] : widths[0];
        const branch = parts.filter((p) =>
          p.part.includes(".junction." + String(turn) + ".crossing."),
        );
        const neighbor: Cell = [pos[0] + delta[0], pos[1] + delta[1]];
        if (d === across && (neighbor[d] < left || neighbor[d] > right)) {
          expect(branch).toHaveLength(0);
          continue;
        }
        count++;
        const bars = branch.filter((p) => p.part.includes(".bar."));
        expect(bars.length).toBeGreaterThan(4);
        expect(bars.every((p) => p.tint > hub.tint)).toBe(true);
        const span = (k: 0 | 1) =>
          Math.max(...branch.map((p) => p.hi[k])) - Math.min(...branch.map((p) => p.lo[k]));
        expect(span(d)).toBeCloseTo(rim - opposite - 0.12, 4);
        expect(span(other)).toBeCloseTo(2 * width, 4);
        const ends = (panels: readonly Rectangle[], cut: number) =>
          [
            ...new Set(
              panels
                .filter((r) => r.lo[d] === cut || r.hi[d] === cut)
                .flatMap((r) => [r.lo[other], r.hi[other]]),
            ),
          ].sort((l, r) => l - r);
        const cuts = [-rim, -width - 0.12, -width, -0.06, 0, 0.06, width, width + 0.12, rim].map(
          snap,
        );
        expect(ends(parts, sign * rim)).toEqual(cuts);
        const peer = tiles.get(neighbor.join()) ?? [];
        expect(ends(peer, -sign * rim)).toEqual(cuts);
        expect(
          peer.filter((r) => r.part.endsWith(".lane.left") || r.part.endsWith(".lane.right")),
        ).toHaveLength(2);
        if (page(pos).join() !== page(neighbor).join()) paired++;
      }
      if (count === 3) tees++;
      else if (count === 4) pluses++;
      else throw Error("Unconnected motor junction");
    }
  expect(
    [...tiles.values()].some((parts) => parts.some((r) => r.part.endsWith(".crossing.left.walk"))),
  ).toBe(true);
  expect(paired).toBeGreaterThan(0);
  expect(tees).toBe((rows.length - 2) * 2);
  expect(pluses).toBe((rows.length - 2) * (columns.length - 2));
  expect(pluses).toBeGreaterThan(0);
  return { tees, pluses, paired, peak };
}
