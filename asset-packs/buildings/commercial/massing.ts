import { ContractFault } from "@scenurgy/contracts";
import { edges, place, type Point } from "../apartments/massing";
import { hull } from "../apartments/slab";
import type { Commercial } from "./parameters";

/** One vertical circulation stack in its local XZ frame. Positive X follows the street. */
export interface Tower {
  /** Stable ordinal within the site. */ readonly id: string;
  /** Translation along the street after fitting the swept envelope, metres. */ readonly x: number;
  /** Storey count and structural pins for this stack. */ readonly p: Commercial;
  /** Clockwise inner faces of the wall at each finished floor. */ readonly rings: readonly Point[][];
  /** Inscribed clear rectangle common to every level of the stack. */
  readonly core: { readonly width: number; readonly depth: number };
  /** Indices of portals to the preceding and following stacks. */
  readonly left: ReadonlySet<number>;
  readonly right: ReadonlySet<number>;
}

/** @param p - Building controls. @param shared - Number of storeys common to both towers.
 * @param base - Ground-connected levels, including the lobby of a compound plan.
 * @returns Common landing indices. Use evenly distributed ranks with a movable group
 * centre. Keeping at least one integer step per rank prevents an accidental duplicate
 * from rounding. There is no skybridge below grade or above the shorter roof. */
function connections(p: Commercial, shared: number, base: number) {
  const result = new Set<number>();
  for (let i = 0; i < Math.min(base, shared); i++) result.add(i);
  const lo = Math.max(base, 1),
    available = shared - lo;
  const count = Math.min(available, p.bridges);
  if (count > 0) {
    const spare = available - count;
    // Use half the spare levels for spacing, leaving the other half for positioning.
    const spread = count === 1 ? 0 : Math.ceil(spare / 2);
    const start = lo + Math.round((spare - spread) * p.bridgeLevel);
    for (let i = 0; i < count; i++)
      result.add(start + i + Math.round((i * spread) / Math.max(1, count - 1)));
  }
  return result;
}

/** @param p - Wing dimensions and edge tessellation. @returns Clockwise hull in metres.
 * Sample support points half a sector either side of each axis, then normalize by
 * the maximum ordinate. Each pole thus has a straight tangent for the entry joinery.
 * A lens uses a shallower circular arc on each side, meeting at two clipped tips. */
function section(p: Commercial): Point[] {
  const w = (p.footprint === "round" ? Math.max(p.width, p.depth) : p.width) / 2;
  const h = p.footprint === "round" ? w : p.depth / 2;
  if (p.footprint === "rectangle")
    return [
      [-w, h],
      [w, h],
      [w, -h],
      [-w, -h],
    ];
  if (p.footprint === "chamfer") {
    const k = Math.min(w, h) * (0.08 + 0.64 * p.roundness);
    return [
      [-w + k, h],
      [w - k, h],
      [w, h - k],
      [w, -h + k],
      [w - k, -h],
      [-w + k, -h],
      [-w, -h + k],
      [-w, h - k],
    ];
  }
  // Octagon through 18-gon with regular angles for civic rotundas.
  const n = p.footprint === "polygon" ? 4 + 2 * p.facets : 4 * p.facets;
  const exp = p.footprint === "soft" ? 0.23 + 0.77 * p.roundness : 1;
  const power = (v: number) => Math.sign(v) * Math.abs(v) ** exp;
  const points = Array.from({ length: n }, (_, i): Point => {
    const angle = (2 * Math.PI * (i - 0.5)) / n;
    const u = Math.sin(angle),
      v = Math.cos(angle);
    // Sagitta of a circle centred beyond the opposite half, rescaled to
    // maintain the requested depth. The two arcs share their X extrema.
    const radius = 1.04 + 1.6 * p.roundness;
    const lens =
      Math.sign(v) * (Math.sqrt(radius * radius - u * u) - Math.sqrt(radius * radius - 1));
    return [power(u), p.footprint === "lens" ? lens : power(v)];
  });
  const sx = w / Math.max(...points.map(([x]) => x)),
    sz = h / Math.max(...points.map(([, z]) => z));
  return points.map(([x, z]) => [x * sx, z * sz]);
}

/** @param p - Full brief. @returns Number of continuous base levels.
 * A return wing joins the trunk at least on the public ground floor. */
export function podium(p: Commercial) {
  return Math.min(p.floors, Math.max(p.podiumFloors, p.composition === "linear" ? 0 : 1));
}

/** @param p - Per-stack dimensions. @param index - Position in the row.
 * @param n - Number of stacks. @returns Rearward extension before taper.
 * Returns deepen the end bays without moving their public entry axes. */
function rear(p: Commercial, index: number, n: number) {
  const end = index === 0 || index === n - 1;
  const extend =
    p.composition === "ell"
      ? index === 0
      : p.composition === "u"
        ? end
        : p.composition === "comb" && index % 2 === 0;
  return extend ? p.depth * p.returnDepth : 0;
}

/** @param p - Admitted design. @param index - Tower ordinal. @param n - Number of towers.
 * @param links - Landing floor set on either side. @returns The inner storey envelopes.
 * Upper setbacks use a discrete height parameter independent of continuous rotation.
 * A wave and a bulge scale multiplicatively to keep even the smallest pinched plan positive. */
function stack(p: Commercial, index: number, n: number, links: Set<number>) {
  const base = podium(p),
    extension = rear(p, index, n),
    unit = section(p);
  const mirror = p.mirror && index % 2 === 1 ? -1 : 1;
  return Array.from({ length: p.floors }, (_, i): Point[] => {
    if (i < base) {
      const w = p.width / 2 + p.podiumProjection,
        h = p.depth / 2 + p.podiumProjection;
      return [
        [-w, h],
        [w, h],
        [w, -h - extension],
        [-w, -h - extension],
      ];
    }
    const t = (i - base) / Math.max(1, p.floors - base - 1);
    const stage = p.setbacks ? Math.floor(t * p.setbacks) / p.setbacks : t;
    const cycle = Math.sin(2 * Math.PI * t * p.waveCycles);
    const middle = Math.sin(Math.PI * t);
    const scale =
      (1 - p.taper * stage) * (1 + 0.17 * p.wave * cycle) * (1 + 0.32 * p.belly * middle);
    const shift: Point = [
      mirror * (p.driftX * t + (Math.floor((i - base) / p.blockFloors) % 2) * p.cantilever),
      p.driftZ * t,
    ];
    const yaw = (mirror * t * p.twist * Math.PI) / 180;
    const ring = unit.map(([x, z]) =>
      place([x * scale, (z + (Math.min(0, z) * 2 * extension) / p.depth) * scale], yaw, shift),
    );
    // Preserve the vertical reservations by completing the convex hull with
    // their corners. Unlike uniform enlargement, this does not inflate a narrow
    // leaning tower into a huge block to accommodate a single clipped corner.
    if (p.interior) ring.push([-11, 9], [11, 9], [11, -9], [-11, -9]);
    if (i === 0) {
      const front = Math.max(...ring.map(([, z]) => z));
      const half = p.doorWidth / 2 + 0.55;
      ring.push([-half, front], [half, front]);
    }
    // Retain a full flat docking face, not a point contact on the rotated skin.
    // Include the centre even on an unoccupied tower whose axis has drifted.
    if (links.has(i)) {
      const side = p.bridgeWidth / 2 + 0.35;
      const xs = ring.map(([x]) => x);
      for (const x of [Math.min(-2, ...xs), Math.max(2, ...xs)]) ring.push([x, -side], [x, side]);
    }
    // Snap analytical axis ties to a common micrometre grid before sorting.
    // A tiny sin/cos discrepancy can otherwise sort a tangent pole between
    // its endpoints and cause the hull tolerance to discard one of them.
    const snap = (v: number) => Math.round(v * 1e6) / 1e6;
    return hull(ring.map(([x, z]): Point => [snap(x), snap(z)]));
  });
}

/** @param rings - Half-space intersections, each enclosing the protected rectangle.
 * @returns Largest uniform enlargement of that rectangle contained in ALL rings.
 * For outward n, max(n·corner) = 11|nx|+9|nz|. Its ratio to n·a is independent
 * of normal length. The common span allows a large hall to expand its court. */
function common(rings: Point[][]) {
  let k = Infinity;
  for (const ring of rings)
    for (const [a, b] of edges(ring)) {
      const x = a[1] - b[1],
        z = b[0] - a[0];
      k = Math.min(k, (x * a[0] + z * a[1]) / (11 * Math.abs(x) + 9 * Math.abs(z)));
    }
  k = Math.max(1, k);
  return { width: 22 * k, depth: 18 * k };
}

/** @param p - Whole design. @returns Non-overlapping wings and common portal stations.
 * Reserve actual X extrema after rotation and drift. An asymmetric skyline may
 * therefore have unequal spacing even with a constant clear gap. */
export function towers(p: Commercial): Tower[] {
  const minimum = { linear: 1, ell: 2, u: 3, comb: 5 }[p.composition];
  const n = Math.max(p.towers, minimum);
  const specs = Array.from({ length: n }, (_, i) => ({
    ...p,
    floors: Math.max(
      1,
      podium(p),
      Math.round(p.floors * (1 - (p.asymmetry * i) / Math.max(1, n - 1))),
    ),
  }));
  const count = specs.reduce((sum, q) => sum + q.floors, 0);
  if (count > 260)
    throw new ContractFault("BudgetExceeded", "/commercial", "Reduce towers or floors per asset");
  const joins = specs.map((q, i) =>
    connections(q, Math.min(q.floors, specs[i + 1]?.floors ?? 0), podium(p)),
  );
  let x = 0,
    edgesUsed = 0;
  const result = specs.map((q, i) => {
    const left = joins[i - 1] ?? new Set<number>(),
      right = joins[i] ?? new Set<number>();
    const rings = stack(q, i, n, new Set([...left, ...right]));
    const xs = rings.flatMap((r) => r.map(([u]) => u));
    edgesUsed += xs.length;
    if (edgesUsed > 2700)
      throw new ContractFault("BudgetExceeded", "/commercial", "Reduce curved wall runs per asset");
    const low = Math.min(...xs),
      high = Math.max(...xs);
    const origin = x - low;
    x += high - low + p.gap + 2 * p.wallThickness;
    return { id: "t" + String(i), p: q, x: origin, rings, core: common(rings), left, right };
  });
  // Use the structural centre of the outermost cores as the site origin so a
  // single tower always stands at zero even after leaning or asymmetric setbacks.
  const centre = ((result[0]?.x ?? 0) + (result.at(-1)?.x ?? 0)) / 2;
  return result.map((w) => ({ ...w, x: w.x - centre }));
}
