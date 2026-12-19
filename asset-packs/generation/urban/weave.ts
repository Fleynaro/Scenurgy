import type { Surface, XZ } from "../contracts";
import { dice, pointInPolygon, segmentDistance } from "../core";
import type { District, Run, SurveyInput } from "./district";
import type { fabric } from "./fabric";
import { address, distance, heading, interpolate, sweep } from "./metric";
import { collectorWidth } from "./interchange";
import type { QuayRoom } from "./junction";
import { terraceWalks } from "./local-walks";
import { streetGrade, type StreetGrade } from "./street-lift";

interface Swap {
  readonly prior: string;
  readonly next: Run;
  readonly split?: string;
  readonly preserve?: string;
}

/** @param d - One neighbourhood's signed parcel addresses.
 * @param input - Local rights of way and hard reservations.
 * @param surface - Signed shore and actual terrain.
 * @param roads - Mandatory lines precede inferred links.
 * @param design - Collector hierarchy and protected diagonals.
 * @param allowed - Original street's full land, density, and wet-edge test.
 * @returns A local edge exchange. A receiving corner must already have an
 * *actual* street to the old endpoint. The other side of that triangle
 * is on a collector boundary and cannot itself be replaced. Thus any old
 * path can still be traversed without adding a dense crosshatch of roads.
 *
 * Membership is evaluated from signed addresses, never by empty slots in
 * a cropped array. At a seam, an apparently vacant approach may simply
 * belong to the adjacent page. */
export function weave(
  d: District,
  input: SurveyInput,
  surface: Surface,
  roads: readonly Run[],
  design: ReturnType<typeof fabric>,
  allowed: (r: Run) => boolean,
) {
  if (d.pitch < 60 || d.radius < 285 || !d.density) return;
  const active = input.map.features
    .filter((f) => f.kind === "area" && f.role === "district")
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.id < b.id ? -1 : 1));
  const phase = dice(input.map.seed, d.zone.id + ":quarters");
  const radius = 4.4;
  // Survey the shared grade only when a signed hillside replacement actually succeeds.
  let grade: StreetGrade | null = null;
  function lane(i: number, j: number, horizontal: boolean) {
    return design?.link(i, j, horizontal) ?? ((horizontal ? j : i) % 4 === 0 ? 2 : 1);
  }
  const blocked = (p: XZ) =>
    roads.some((r) => segmentDistance(p, r.a, r.b) < d.pitch * 1.08 + r.radius);
  const approaches = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;
  function clear(x: number, z: number, dir: number, ignore?: XZ) {
    const a = d.at(x, z);
    for (const [dx, dz] of approaches) {
      const q = d.at(x + dx, z + dz);
      if (q === ignore) continue;
      if (distance(a, q) < 51 || Math.cos(heading(a, q) - dir) > 0.823) return false;
    }
    return true;
  }
  function swap(i: number, j: number, sx: number, sz: number, kind: string,
    room: QuayRoom): Swap | undefined {
    const p = d.at(i, j),
      x = i + sx,
      z = j + sz,
      b = d.at(x, z);
    if (d.preserveCore && ((x === 0 && Math.abs(z) <= 2) || (z === 0 && Math.abs(x) <= 3))) return;
    if (blocked(b)) return;
    const reach = distance(p, b);
    if (reach < d.pitch * 0.95 || reach > d.pitch * 1.79) return;
    // Reserve every existing boulevard and its two outside corners.
    if (
      design &&
      (design.diagonal(i, j) ||
        design.diagonal(x, z) ||
        design.diagonal(Math.min(i, x), Math.min(j, z)) === 1 ||
        design.diagonal(Math.min(i, x), Math.max(j, z)) === -1)
    )
      return;
    const dir = heading(p, b);
    const through = clear(x, z, dir + Math.PI);
    // A collectors' terminal with a vacant mouth can be a depot. Never
    // consume that role for a short-cut off the city boundary.
    if (
      d.density >= 0.65 &&
      !approaches.every(([dx, dz]) => pointInPolygon(d.at(x + dx, z + dz), d.zone.points))
    )
      return;
    const next: Run = {
      id: address(d.zone.id, "passage", kind, i, j, sx, sz),
      source: d.zone.id,
      ...sweep(p, b, radius),
      width: radius * 2,
      district: d,
      frontage: "infill",
    };
    if (!allowed(next)) return;
    // Do not reject an independently fitted receiving tap when a direct
    // quay connection would consume a fixed collector's physical mouth.
    const direct = (prior: string) => kind !== "quay" || room(next, prior);
    const fx = Math.min(i, x),
      fz = Math.min(j, z);
    // Never pave over a break in the grid: a terminating collector can
    // legitimately use the missing fourth arm for a depot or forecourt.
    if (kind !== "quay" && (!lane(fx, j, true) || !lane(i, fz, false))) return;
    const first = Math.cos(heading(p, d.at(x, j)) - dir) > Math.cos(heading(p, d.at(i, z)) - dir);
    for (const horizontal of [first, !first]) {
      const ei = horizontal ? fx : i,
        ej = horizontal ? j : fz;
      if (lane(ei, ej, horizontal) !== 1) continue;
      const q = horizontal ? d.at(x, j) : d.at(i, z);
      if (blocked(q)) continue;
      const other = horizontal ? lane(x, fz, false) : lane(fx, z, true);
      if (!other) continue;
      // The previous endpoint needs a *second* real departure, not merely
      // an edge into an unseen bay. A protected gap must stay a gap.
      const continuation = horizontal
        ? lane(x, Math.min(j, j - sz), false)
        : lane(Math.min(i, i - sx), z, true);
      const carry = continuation === 2 ? collectorWidth : radius * 2;
      const opposite = horizontal ? d.at(x, j - sz) : d.at(i - sx, z);
      if (!continuation || !allowed({ ...next, ...sweep(q, opposite, carry / 2), width: carry }))
        continue;
      const alt = other === 2 ? collectorWidth : radius * 2;
      if (
        !allowed({ ...next, ...sweep(q, b, alt / 2), width: alt }) ||
        !allowed({ ...next, ...sweep(p, q, radius) })
      )
        continue;
      const prior = address(d.zone.id, "edge", ei, ej, horizontal ? "east" : "north");
      const perimeter = horizontal
        ? address(d.zone.id, "edge", x, fz, "north")
        : address(d.zone.id, "edge", fx, z, "east");
      // Turn a minor side lane towards the new corner rather than creating
      // a five- or six-way intersection. The outside block receives a bend;
      // q is still reachable via the original q→p leg (never pruned below).
      if (other === 1 && clear(x, z, dir + Math.PI, q) && clear(i, j, dir) && direct(perimeter))
        return { prior: perimeter, next, preserve: prior };
      // A collector is never redirected. Stop at a regular T *before*
      // the major node. Both ties must fit two complete junction mouths.
      const span = distance(q, b);
      if (span >= 76) {
        const tie = interpolate(b, q, Math.max(40 / span, 0.43));
        const bend = Math.abs(Math.cos(heading(tie, p) - heading(tie, b)));
        const cut = { ...next, ...sweep(p, tie, radius) };
        if (bend < 0.65 && clear(i, j, heading(p, tie), q) && allowed(cut) &&
          (kind !== "quay" || room(cut, prior, perimeter)))
          return { prior, next: cut, split: perimeter };
      }
      // A coastal diagonal can make an otherwise retained collector
      // impossible at an existing full hub, even when both centre-lines
      // clear the shore. Keep the original route when its actual mouths
      // would no longer fit. This never changes ordinary overland offers.
      if (through && clear(i, j, dir, q) && (kind === "square" || kind === "quay") && direct(prior))
        return { prior, next };
    }
    return;
  }
  const swaps = new Map<string, Run | null>();
  const taps = new Map<string, XZ>();
  // A full 2x2 perimeter lets minor streets terminate at T-junctions.
  // Count real traversable links, not just membership in the lattice.
  function complete(i: number, j: number, run: Run) {
    for (const side of [-1, 1])
      for (const delta of [-1, 0])
        for (const horizontal of [true, false]) {
          const x = i + (horizontal ? delta : side),
            z = j + (horizontal ? side : delta);
          const cls = lane(x, z, horizontal);
          if (!cls) return false;
          const a = d.at(x, z),
            b = d.at(x + Number(horizontal), z + Number(!horizontal));
          const width = cls === 2 ? collectorWidth : radius * 2;
          if (blocked(a) || !allowed({ ...run, ...sweep(a, b, width / 2), width })) return false;
        }
    return true;
  }
  /** @param i - Signed row. @param j - Signed column. @param p - Fitted station.
   * @param room - Geometry veto from the complete fixed corridor survey. */
  function inspect(i: number, j: number, p: XZ, room: QuayRoom) {
    // Alternating 2x2 blocks keep the destination fan bounded to two
    // opposite local receivers. Preserve exact ramps and portal tangents.
    if (
      i % 2 === 0 ||
      j % 2 === 0 ||
      (i + j) % 4 ||
      (d.preserveCore && Math.abs(i) <= 3 && Math.abs(j) <= 1) ||
      design?.diagonal(i, j) ||
      blocked(p)
    )
      return;
    const wet = surface.wetDistance(p),
      h = surface.urbanLiftAt?.(p) ?? 0;
    if (wet < 18) return;
    const context = active.find((f) => f.kind === "area" && pointInPolygon(p, f.points))?.context;
    const density = context?.density ?? d.density;
    const civic = Math.max(
      context?.gothic ?? d.zone.context?.gothic ?? input.map.context?.gothic ?? 0,
      context?.royal ?? d.zone.context?.royal ?? input.map.context?.royal ?? 0,
    );
    const outside = distance(p, d.center) / d.radius;
    const kind =
      wet < d.pitch * 2.5
        ? "quay"
        : Math.abs(h) > 0.14
          ? "terrace"
          : civic >= 0.54
            ? "forum"
            : density < 0.58 || outside > 0.78
              ? "close"
              : "square";
    const draw = dice(input.map.seed, address(d.zone.id, "quarter", i, j));
    const score = (direction: number) => {
      const b = d.at(i + 1, j + direction),
        a = d.at(i - 1, j - direction);
      if (kind === "quay")
        return -(Math.abs(surface.wetDistance(b) - wet) + Math.abs(surface.wetDistance(a) - wet));
      if (kind === "terrace")
        return -(
          Math.abs((surface.urbanLiftAt?.(b) ?? 0) - h) +
          Math.abs((surface.urbanLiftAt?.(a) ?? 0) - h)
        );
      if (kind === "forum") return -Math.abs(Math.cos(heading(p, d.center) - heading(a, b)));
      if (kind === "close") return Math.cos(i * 0.52 + j * 0.35 + 6.28 * phase) * direction;
      return Math.abs(Math.cos(heading(p, d.center) - heading(a, b)));
    };
    const rise = score(1),
      fall = score(-1);
    if (kind === "terrace" && Math.min(-rise, -fall) > 0.78 * Math.max(-rise, -fall)) return;
    let sign = rise >= fall ? 1 : -1;
    const used: Run[] = [];
    const protectedArms = new Set<string>();
    const apply = (step: number) => {
      const result = swap(i, j, step, step * sign, kind, room);
      if (result) {
        if (kind === "terrace" && grade === null) grade = streetGrade(input.map, surface);
        const walks = kind === "terrace" && grade ? terraceWalks(input, surface, grade, result.next) : undefined;
        const replacement = walks ? { ...result.next, walks } : result.next;
        swaps.set(result.prior, replacement);
        if (result.split) taps.set(result.split, replacement.b);
        if (result.preserve) protectedArms.add(result.preserve);
        used.push(replacement);
      }
    };
    const first = draw < 0.5 ? 1 : -1;
    apply(first);
    if (kind !== "close" || outside < 0.96) apply(-first);
    if (!used.length && kind === "quay") {
      // On a concave bend the preferred tangent may run into the water.
      // Try the opposite diagonal only if its outer end stays in the same
      // one-block shoreline band. There is no invented bridge fallback.
      sign = -sign;
      for (const step of [first, -first]) {
        const tip = d.at(i + step, j + step * sign);
        if (Math.abs(surface.wetDistance(tip) - wet) < d.pitch * 0.9) apply(step);
      }
    }
    const trial = used[0];
    if (!trial || !complete(i, j, trial)) return;
    const targets = approaches
      .map(([dx, dz]) => {
        const x = Math.min(i, i + dx),
          z = Math.min(j, j + dz);
        const id = address(d.zone.id, "edge", x, z, dx ? "east" : "north");
        const b = d.at(i + dx, j + dz);
        if (
          lane(x, z, dx !== 0) !== 1 ||
          swaps.has(id) ||
          protectedArms.has(id) ||
          !allowed({ ...trial, ...sweep(p, b, radius) })
        )
          return;
        const offset = Math.cos(heading(p, trial.b) - heading(p, b));
        return { id, offset };
      })
      .filter((v): v is { id: string; offset: number } => !!v);
    const branches = kind === "square" || (kind === "forum" && draw > 0.5) ? 3 : 2;
    // Preserve the least skewed connection and the surviving face's
    // access. In hillside courts the third uphill cut is not required.
    targets.sort((a, b) => b.offset - a.offset);
    const reduce = used.length + targets.length + protectedArms.size - branches;
    // A side street between two approaches at an acute angle is not a
    // useful dogleg: leave the original connection instead of a U-turn.
    if (reduce > 0 && used.length === 1 && (targets.at(-1)?.offset ?? 1) > 0.25) return;
    for (const candidate of targets.slice(0, Math.max(0, reduce))) swaps.set(candidate.id, null);
  }
  function extend(next: Run[], out: Run[]) {
    for (const run of next) {
      if (swaps.has(run.id)) continue;
      const tap = taps.get(run.id);
      // A transverse mouth creates a T on the carriageway. It does not
      // partition the logical corridor or make a new tram destination.
      out.push(tap ? { ...run, tap } : run);
    }
  }
  return { swaps, inspect, extend };
}
