import { erected, frame } from "../houses/frame";
import { deck } from "./interior/plan";
import { placeGalleryMotion } from "../houses/gallery-motion";
import { Draft, type V } from "../houses/draft";
import type { Apartment } from "./parameters";
import { edges, place, wings, type Wing, type Point } from "./massing";
import { facade } from "./facade";
import { floorPlan, interior } from "./interior";
import type { Well } from "./interior/plan";
import { crown, terrace } from "./crown";
import { addition } from "./annex";
import { hull, offset, slab, type Bearing } from "./slab";
import { ContractFault } from "@scenurgy/contracts";

/** @param wing - Rigid site placement. @param local - Point in its own section.
 * @returns Site metres after rotation about the core. Vertical axes stay parallel. */
function absolute(wing: Wing, [x, y, z]: V): V {
  const [u, v] = place([x, z], wing.yaw, wing.center);
  return [u, y, v];
}

/** @param site - Combined static draft. @param local - Completed wing.
 * @param wing - Single upright frame. Move both visual and physical stock. A yaw
 * about site Y composes by addition because Draft applies its yaw last. */
function attach(site: Draft, local: Draft, wing: Wing) {
  for (const [id, g] of local.groups)
    site.group(id, g.type, absolute(wing, g.position), g.parent, g.windowUse);
  placeGalleryMotion(site, local, [wing.center[0], 0, wing.center[1]], wing.yaw);
  const rotate = { ...wing, center: [0, 0] as Point };
  for (const s of local.shapes) {
    if (!wing.yaw && !wing.center[0] && !wing.center[1]) {
      site.shapes.push(s);
      continue;
    }
    site.shapes.push({
      ...s,
      center: absolute(wing, s.center),
      options: { ...s.options, rotateY: (s.options.rotateY ?? 0) + wing.yaw },
      ...(s.points && s.outward
        ? {
            points: s.points.map((point) => absolute(wing, point)),
            outward: absolute(rotate, s.outward),
          }
        : {}),
    });
  }
}

/** @param a - Beginning of the wall run. @param b - End of run.
 * @param partition - Inside wall endpoint. @returns Distance along this wall when
 * its supporting line contains the contact to within a tenth of a millimetre. */
function project(a: Point, b: Point, partition: Point): number[] {
  const x = b[0] - a[0],
    z = b[1] - a[1],
    r = partition[0] - a[0],
    s = partition[1] - a[1],
    l = Math.hypot(x, z);
  const u = (x * r + z * s) / l;
  return Math.abs(x * s - z * r) < 1e-4 * l && u >= 0 && u <= l ? [u] : [];
}

/** @param w - Current wing. @param all - Neighbouring volumes. @param i - Floor index.
 * @param a - Local start. @param b - Local end. @returns Wall runs covered by neighbours.
 * Project the opposing skin onto the wall normal and tangent. Only edges with
 * outward normals facing a nearby wing need a blank fire separation. Extend the
 * blank interval by the largest projection to keep balconies clear in re-entrant corners. */
function party(w: Wing, all: readonly Wing[], i: number, a: Point, b: Point): Point[] {
  const start = place(a, w.yaw, w.center),
    end = place(b, w.yaw, w.center);
  const dx = end[0] - start[0],
    dz = end[1] - start[1],
    length = Math.hypot(dx, dz);
  const result: Point[] = [];
  const t = w.p.wallThickness,
    clearance = Math.max(w.p.balconyDepth, w.p.bayDepth) + t;
  for (const n of all) {
    const ring = n.rings[i];
    if (!ring || n === w) continue;
    const normal: number[] = [],
      tangent: number[] = [];
    for (const point of ring) {
      const [x, z] = place(point, n.yaw, n.center);
      normal.push(((z - start[1]) * dx - (x - start[0]) * dz) / length);
      tangent.push(((x - start[0]) * dx + (z - start[1]) * dz) / length);
    }
    if (Math.max(...normal) < t || Math.min(...normal) > clearance + t) continue;
    const lo = Math.min(...tangent),
      hi = Math.max(...tangent);
    if (hi > 0 && lo < length) result.push([lo - clearance, hi + clearance]);
  }
  return result;
}

/** @param p - Full request. @param seed - Stable SDK variation. @param level - One resident
 * representation. @param cut - Optional inspection ceiling, one-based, zero shows all.
 * @param signal - Cancellation at every floor. @returns One CPU-only stock schedule.
 * Plans provide facade contacts on every level. Room stock and open slabs are
 * emitted only on the Near pass. No editor choices enter persistent construction.
 * @param infill - Opt-in retained-deck contract. Only a single axis-aligned
 * prismatic wing can share a common well. Do NOT generate then suppress
 * the Gallery stairs: their reservations would still influence windows. */
export function survey(
  p: Apartment,
  seed: number,
  level: number,
  cut = 0,
  signal?: AbortSignal,
  infill?: {
    readonly stops: readonly Point[];
    readonly cut: Well;
    readonly seat?: { readonly count: number; readonly insetM: number };
  },
  interactive = false,
) {
  const sections = wings(p),
    d = new Draft(level, seed, interactive),
    bearings: Bearing[] = [];
  if (infill) {
    const { x0, x1, z0, z1 } = infill.cut;
    if (
      p.unfinished ||
      !p.interior ||
      sections.length !== 1 ||
      p.footprint !== "bar" ||
      p.annex !== "none" ||
      p.twist ||
      p.taper ||
      p.driftX ||
      p.driftZ ||
      p.wave ||
      cut ||
      !(
        x0 > -p.width / 2 &&
        x0 < x1 &&
        x1 < p.width / 2 &&
        z0 > -p.depth / 2 &&
        z0 < z1 &&
        z1 < p.depth / 2
      )
    )
      throw RangeError("Unseated common core");
  }
  const count = sections.reduce(
    (sum, w) => sum + (w.p.floors * 2 * (w.p.width + w.p.depth)) / 3,
    0,
  );
  // Reject pathological cross-products early in the worker, before allocating
  // hundreds of thousands of individual wall frames. Never truncate a building.
  const rows = sections.reduce((sum, w) => sum + w.p.floors, 0);
  if (rows > 240 || rows * (sections[0]?.rings[0]?.length ?? 4) > 2400)
    throw new ContractFault(
      "BudgetExceeded",
      "/apartments",
      "Reduce sections, curve segments or storeys for one asset",
    );
  const left = sections.reduce((best, w) => (w.center[0] < best.center[0] ? w : best));
  const additionFloors = Math.max(1, Math.min(3, Math.round(left.p.floors * p.annexHeight)));
  // Curved or moving skins cannot serve as a flat fourth wall. A rotated return
  // also presents its own entrance, so leave an independent 3.5 m access lane.
  const detached = !!(
    left.yaw ||
    p.twist ||
    p.driftX ||
    p.driftZ ||
    p.taper ||
    p.wave ||
    (left.rings[0]?.length ?? 4) > 4
  );
  const roofCut = !p.unfinished && !!cut && !!p.interior && level === 0;
  let area = 0;
  const entries: { id: string; position: V; yaw: number }[] = [];
  for (const w of sections) {
    const q = w.p;
    const local = new Draft(level, seed, interactive);
    local.group(w.id, "ResidentialSection", [0, 0, 0], "building");
    const records: Bearing[] = [];
    const ground = w.rings[0]?.[0];
    if (!ground) throw Error("Missing entrance");
    if (!p.unfinished)
      entries.push({
        id: w.id + ".entry",
        position: absolute(w, [0, 0, ground[1] + p.wallThickness]),
        yaw: w.yaw,
      });
    const erectedFloors = erected(q.floors, q.unfinished);
    for (const [i, ring] of w.rings.entries()) {
      signal?.throwIfAborted();
      if ((roofCut && i >= cut) || i > erectedFloors) break;
      const parent = w.id + ".f" + String(i);
      local.group(parent, "Storey", [0, i * p.storeyHeight, 0], w.id);
      if (q.unfinished) {
        // Use the designed contours, including varying setback/twist. At a
        // transition one deck bridges both frames instead of clipping the posts.
        const below = w.rings[i - 1];
        const contour = offset(
          below ? hull([...below, ...ring]) : ring,
          Math.max(p.wallThickness, 0.27),
        );
        slab(local, { ...q, interior: false }, parent, i, contour, [], records);
        for (const [a, b] of edges(ring)) area += (a[1] * b[0] - a[0] * b[1]) / 2;
        frame(local, { ...q, parent, ring, y: i * q.storeyHeight, slabDepth: deck, floor: i });
        if (local.shapes.length + d.shapes.length > 43000)
          throw new ContractFault(
            "BudgetExceeded",
            "/apartments",
            "Frame exceeds the worker allowance",
          );
        continue;
      }
      const plan = infill ? undefined : floorPlan(q, i, ring);
      const stops = infill?.stops ?? plan?.stops ?? [];
      const holes = infill ? (i ? [infill.cut] : []) : level ? [] : (plan?.holes ?? []);
      const prev = w.rings[i - 1];
      const projection = i
        ? p.ledge + 0.38 * p.streamline + 0.34 * p.tropical + 0.72 * p.terraces
        : 0.08;
      const footprint = offset(
        prev ? hull([...ring, ...prev]) : ring,
        p.wallThickness + projection,
      );
      slab(
        local,
        q,
        parent,
        i,
        footprint,
        holes,
        records,
        infill?.seat && { ...infill.seat, well: infill.cut },
      );
      terrace(local, q, parent, footprint, i);
      for (const [j, [a, b]] of edges(ring).entries()) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        area += (a[1] * b[0] - a[0] * b[1]) / 2;
        const blocked = party(w, sections, i, a, b);
        if (!detached && p.annex !== "none" && w === left && i < additionFloors && a[1] < b[1])
          blocked.push([0, length]);
        facade(local, q, {
          parent,
          id: parent + ".e" + String(j),
          a,
          b,
          floor: i,
          count,
          blocked,
          contacts: stops.flatMap((point) => project(a, b, point)),
          ...(i === 0 && j === 0 ? { entrance: length / 2 } : {}),
        });
      }
      if (!level && p.interior && plan) interior(local, q, parent, plan);
      if (local.shapes.length + d.shapes.length > 43000)
        throw new ContractFault(
          "BudgetExceeded",
          "/apartments",
          "Detailed stock exceeds the worker allowance",
        );
    }
    if (q.unfinished ? erectedFloors === q.floors : !roofCut || q.floors < cut) {
      const id = w.id + ".roof",
        top = w.rings.at(-1);
      if (!top) throw Error("Missing roof");
      local.group(id, "Roof", [q.driftX, q.storeyHeight * q.floors, q.driftZ], w.id);
      slab(
        local,
        q,
        id,
        q.floors,
        offset(top, q.unfinished ? Math.max(p.wallThickness, 0.27) : p.wallThickness),
        [],
        records,
      );
      if (!q.unfinished) crown(local, q, id, top);
    }
    attach(d, local, w);
    for (const r of records)
      bearings.push({
        ...r,
        center: absolute(w, r.center),
        size: Math.abs(Math.sin(w.yaw)) > 0.5 ? [r.size[2], r.size[1], r.size[0]] : r.size,
      });
  }
  if (!p.unfinished && p.annex !== "none" && (!roofCut || cut >= additionFloors)) {
    const footprint = left.rings
      .slice(0, additionFloors)
      .flatMap((r) => r.map((point) => place(point, left.yaw, left.center)));
    const zs = footprint.map((v) => v[1]);
    addition(d, p, {
      detached,
      minX: Math.min(...footprint.map((v) => v[0])) - p.wallThickness - (detached ? 3.5 : 0),
      front: Math.max(...zs),
      back: Math.min(...zs),
      height: additionFloors * p.storeyHeight,
    });
  }
  if (roofCut) {
    // Remove the lintels on the opened floor so the accessible paths remain legible from above.
    let next = 0;
    for (const s of d.shapes)
      if (
        !(
          s.id.includes(".f" + String(cut - 1) + ".inside.") &&
          (s.type === "DoorLintel" || (s.type === "Partition" && s.id.endsWith(".above")))
        )
      )
        d.shapes[next++] = s;
    d.shapes.length = next;
  }
  return { d, bearings, entries, area };
}
