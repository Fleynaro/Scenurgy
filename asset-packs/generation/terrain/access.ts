import type { Area, Bounds, PageInput, XZ } from "../contracts";
import { dice } from "../core/index";
import { expand, pointBounds, spatialIndex } from "../core/spatial";
import { distance, type LandSurface } from "./fields";
import { bays, offset, type Bay } from "./shore";

type Landing = { depth: number; side: number; width: number };
export type Run = { frame: Bay; a: Landing; b: Landing; bounds: Bounds };
export type Approach = { runs: Run[]; used: (p: XZ, r: number) => boolean };
const blank: Approach = { runs: [], used: () => false };

/** @param input - A native owner or a larger skyline window.
 * @param field - Signed survey. @returns True when any access can reach
 * this window. Signed polygon distances are 1-Lipschitz, including the
 * min/max reclamation operation. Never scan the open ocean for palms. */
export function nearby(input: PageInput, field: LandSurface) {
  if (!field.landscape.marine) return false;
  const { min, max } = input.bounds;
  return (
    Math.abs(field.seaDistance({ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2 })) <=
    Math.hypot(max.x - min.x, max.z - min.z) / 2 + 102
  );
}

/** @param p - World location. @param context - Effective local override.
 * @param towns - Explicit urban/settlement rings in this page's halo.
 * @returns True for a developed coast. An inferred district, climate, or
 * uninhabited tract cannot by itself introduce seaside infrastructure. */
export function developed(
  p: XZ,
  context: ReturnType<PageInput["contextAt"]>,
  towns: readonly Area[],
) {
  return (
    context.era !== "medieval" && context.density !== 0 && towns.some((f) => distance(p, f) < 48)
  );
}

/** @param input - Accepted features and effective contexts. @returns Source
 * domains, not planning districts or inferred suburban extents. */
export function shoreTowns(input: PageInput) {
  const { map } = input;
  return map.features.filter(
    (f): f is Area =>
      f.kind === "area" &&
      (f.role === "city" || f.role === "settlement") &&
      !f.id.startsWith("~auto:") &&
      (f.context?.density ?? map.context?.density) !== 0,
  );
}

/** @param p - Terrain vertex. @param run - One affine strip span.
 * @returns Sideways distance and easement width at this crust vertex.
 * Linear interpolation on a triangle makes the same boundary usable
 * for paving, planting and shared signed edges. */
export function lateral(p: XZ & { sea: number }, run: Run) {
  const { a, b, frame } = run;
  const t = (p.sea - a.depth) / (b.depth - a.depth);
  return {
    v: (p.x - frame.x) * frame.u + (p.z - frame.z) * frame.v - a.side - t * (b.side - a.side),
    w: a.width + t * (b.width - a.width),
  };
}

/** @param input - Survey. @param field - Canonical unmodified landscape.
 * @returns A bounded set of diagonal climbs, flared lookout landings and
 * (only where the whole course fits) links to a nearby authored street.
 * These are surface finishes, never claims for roads, grading or car traffic. */
export function approaches(input: PageInput, field: LandSurface): Approach {
  if (!nearby(input, field)) return blank;
  const towns = shoreTowns(input);
  if (!towns.length) return blank;
  const blockers = spatialIndex(input.reservations.map((r) => ({ bounds: r.bounds, value: r.id })));
  const runs: Run[] = [];
  const ramp = (frame: Bay, a: Landing, b: Landing) => {
    const p = offset(frame, a.side, a.depth),
      q = offset(frame, b.side, b.depth);
    const bounds = expand(
      {
        min: { x: Math.min(p.x, q.x), z: Math.min(p.z, q.z) },
        max: { x: Math.max(p.x, q.x), z: Math.max(p.z, q.z) },
      },
      Math.max(a.width, b.width) + 0.8,
    );
    runs.push({ frame, a, b, bounds });
  };
  for (const frame of bays(input, field, towns)) {
    // Leave one headland natural between clusters. A long ribbon of
    // identical stairs is no better than a long ribbon of umbrellas.
    if (frame.station % 3 === 1 || frame.pitch < 35) continue;
    const heading = frame.wing * (13 + 6 * dice(input.map.seed, frame.hub + ":slope"));
    const bend = frame.wing * (2.7 + dice(input.map.seed, frame.hub + ":turn"));
    const top = offset(frame, bend, 34);
    const ctx = input.contextAt(top);
    if (
      !developed(top, ctx, towns) ||
      dice(input.map.seed, frame.hub + ":gate") >= (ctx.urbanDetail ?? 1)
    )
      continue;
    const a = { depth: 21.06, side: -heading * 0.67, width: 1.98 };
    const b = { depth: 30.8, side: bend, width: 1.85 };
    const c = { depth: 33.65, side: bend, width: 3.7 };
    const d = { depth: 36.35, side: bend, width: 3.7 };
    const e = { depth: 39, side: bend, width: 1.22 };
    let clear = true;
    for (let m = 21; m <= 39; m += 1.5) {
      const t = Math.min(1, Math.max(0, (m - a.depth) / (b.depth - a.depth)));
      const p = offset(frame, a.side + t * (b.side - a.side), m);
      const s = field.landscape.survey(p);
      if (
        Math.abs(s.sea - m) > 0.6 ||
        s.fresh < 42 ||
        s.road < 6 ||
        s.forest <= 2 ||
        !developed(p, input.contextAt(p), towns) ||
        blockers(expand(pointBounds(p), m > 30 ? 4.4 : 2.4)).length
      ) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    ramp(frame, a, b);
    ramp(frame, b, c);
    ramp(frame, c, d);
    ramp(frame, d, e);
    // Stop at the public apron: a property, a forest, an estuary or a
    // lateral turn is not an invitation to draw a path through a façade.
    for (let m = 40; m <= 94; m++) {
      const p = offset(frame, bend, m),
        s = field.landscape.survey(p);
      if (
        Math.abs(s.sea - m) > 0.76 ||
        s.fresh < 10 ||
        s.forest <= 1 ||
        !developed(p, input.contextAt(p), towns)
      )
        break;
      const blocked = blockers(expand(pointBounds(p), 1.24)).length > 0;
      if (blocked || s.road < 2.4) {
        if (s.road < 8 && m > 42)
          ramp(frame, e, { depth: m - (blocked ? 0.5 : 0), side: bend, width: 1.22 });
        break;
      }
    }
  }
  if (!runs.length) return blank;
  const candidates = spatialIndex(runs.map((r) => ({ bounds: r.bounds, value: r })));
  return {
    runs,
    used: (p, r) => {
      const list = candidates(expand(pointBounds(p), r));
      if (!list.length) return false;
      const sea = field.seaDistance(p);
      return list.some((run) => {
        if (sea < run.a.depth - r || sea > run.b.depth + r) return false;
        const { v, w } = lateral({ ...p, sea }, run);
        return Math.abs(v) < w + 1.55 * r;
      });
    },
  };
}
