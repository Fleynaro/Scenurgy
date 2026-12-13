/** A point on the XZ plan in metres. Coordinates are independent of camera and time. */
export type PlanPoint = readonly [number, number];

/** Exact, unobstructed rectangular foundation; +Y is the bearing surface. */
export interface TerrainPad {
  /** Persistent, pack-local addressing key. */ readonly id: string;
  /** East/west centre, in metres. */ readonly x: number;
  /** Finished plaza elevation, not its base. */ readonly y: number;
  /** North/south centre, in metres. */ readonly z: number;
  /** Full X extent in metres. */ readonly width: number;
  /** Full Z extent in metres. */ readonly depth: number;
}

/** Full-length boulevard, cut through the undercity on the given bearing. */
export interface Avenue {
  /** Local key shared by the trench and its crossing spans. */ readonly id: string;
  /** Degrees from +Z toward +X. */ readonly bearing: number;
  /** Signed metres along the right normal, from the origin. */ readonly offset: number;
  /** Cut width in metres. */ readonly width: number;
}

/** Static composition input. The skyline is built elsewhere and can be omitted entirely. */
export interface TerrainRequest {
  /** Explicit mounting rectangles, independent of the subdivision. */ readonly pads: readonly TerrainPad[];
  /** Near, district, distant. */ readonly lod: 0 | 1 | 2;
  /** Deterministic layout and cladding seed. */ readonly seed?: number;
  /** Emission only, linear fraction 0…1. */ readonly power?: number;
  /** Trench invert in metres. */ readonly baseY?: number;
  /** Horizontal and longitudinal half-extents in metres about (0,0). */ readonly bounds?: PlanPoint;
  /** Target number of compartments before avenue clipping. */ readonly coverage?: number;
  /** Density bias from uniform to fine-grained city centre. */ readonly concentration?: number;
  /** Absolute width of gaps between adjacent decks in metres. */ readonly seam?: number;
  /** Underhang, fraction of footprint removed from the base of a terrace. */ readonly slope?: number;
  /** Roof plant density, 0…1. */ readonly equipment?: number;
  /** Metres per seamless cladding sheet. */ readonly panelPitch?: number;
  /** Separation between candidate footbridges along an avenue in metres. Zero disables them. */ readonly spanInterval?: number;
  /** Replace rather than append. An empty list removes all through cuts. */ readonly avenues?: readonly Avenue[];
}

/** A convex top contour, in cyclic XZ order. */
export interface Deck {
  /** Stable occurrence identifier, independent of array position. */ readonly id: string;
  /** Flat top, in metres. */ readonly y: number;
  /** Convex plan, without a duplicate closing point. */ readonly ring: readonly PlanPoint[];
}

/** Exact bearing between two eligible sides of the same trench. */
export interface Span {
  /** Address of the trench and station. */ readonly id: string;
  /** Bank keys, negative and positive offsets respectively. */ readonly banks: readonly [
    string,
    string,
  ];
  /** Endpoints of the centreline, at the two bank elevations. */ readonly ends: readonly [
    PlanPoint,
    PlanPoint,
  ];
  /** Top level of the two ends, in metres. */ readonly levels: readonly [number, number];
  /** Metres of usable deck across the span. */ readonly width: number;
}

/** A diagonal fan across a longitudinal boulevard is deliberately data, not a
 * special-purpose junction shape. Use fractions of the short side so the
 * standalone demonstration also works on smaller, non-square surveys.
 * @param radius - The shorter half-extent in metres. */
function avenues(radius: number): Avenue[] {
  return [
    { id: "axis", bearing: 0, offset: 0, width: radius * 0.023 },
    { id: "arc", bearing: 57, offset: -0.12 * radius, width: radius * 0.019 },
    { id: "transverse", bearing: 93, offset: radius * 0.18, width: radius * 0.014 },
    { id: "descent", bearing: -38, offset: 0.22 * radius, width: radius * 0.017 },
  ];
}

/** @param v - Candidate scalar. @param lo - Minimum. @param hi - Maximum.
 * @param name - Name to report at the composition boundary. */
function range(v: number, lo: number, hi: number, name: string): number {
  if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError("Invalid terrain " + name);
  return v;
}

/** @param list - One namespace of pad or avenue IDs. Each ID participates
 * in a slot name and must leave enough room for generated suffixes. */
function checkIds(list: readonly { readonly id: string }[]) {
  const used = new Set<string>();
  for (const { id } of list) {
    if (!/^[a-zA-Z0-9_.-]{1,64}$/u.test(id) || used.has(id))
      throw new RangeError("Invalid or duplicate terrain ID: " + id);
    used.add(id);
  }
}

/** Numeric admission before allocation. No correction of a misplaced tower:
 * even an imperceptible crop would change an authored bearing.
 * @param input - Requested independent controls.
 * @returns Survey snapshot; callers may reuse their source arrays. */
export function survey(input: TerrainRequest) {
  const [x, z] = input.bounds ?? [5400, 5400];
  range(x, 900, 30000, "width");
  range(z, 900, 30000, "depth");
  const coverage = range(input.coverage ?? 740, 8, 820, "coverage");
  const seed = range(input.seed ?? 27, 0, 0xffffffff, "seed");
  const lod = range(input.lod, 0, 2, "lod");
  if (![coverage, seed, lod].every(Number.isInteger))
    throw new RangeError("Integer terrain controls required");
  const baseY = range(input.baseY ?? -210, -3000, 1000, "baseY");
  const cuts = input.avenues ?? avenues(Math.min(x, z));
  if (input.pads.length > 384 || cuts.length > 8)
    throw new RangeError("Terrain feature budget exceeded");
  checkIds(input.pads);
  checkIds(cuts);
  for (const a of cuts) {
    range(a.width, 12, Math.min(x, z) * 0.5, "avenue width");
    range(a.bearing, -360, 360, "bearing");
    range(a.offset, -Math.hypot(x, z), Math.hypot(x, z), "offset");
  }
  const pads = input.pads.map((p, i) => {
    range(p.width, 2, 2 * x, "pad width");
    range(p.depth, 2, 2 * z, "pad depth");
    range(Math.abs(p.x) + p.width / 2, 0, x, "pad x");
    range(Math.abs(p.z) + p.depth / 2, 0, z, "pad z");
    range(p.y, baseY + 60, baseY + 5000, "pad level");
    for (let n = 0; n < i; n++) {
      const q = input.pads[n];
      if (
        q &&
        Math.abs(q.x - p.x) * 2 < q.width + p.width &&
        Math.abs(q.z - p.z) * 2 < q.depth + p.depth
      )
        throw new RangeError("Overlapping pads: " + p.id + " and " + q.id);
    }
    return { ...p };
  });
  const interval = range(input.spanInterval ?? 480, 0, 5000, "spanInterval");
  if (interval > 0 && interval < 160)
    throw new RangeError("Bridge interval must be zero or at least 160 m");
  return {
    lod: input.lod,
    seed,
    x,
    z,
    coverage,
    pads,
    cuts,
    baseY,
    // Keep mechanical plant strictly below even the lowest authored tower.
    relief: Math.min(...pads.map((p) => p.y), Math.max(0, baseY + 60)) - baseY,
    concentration: range(input.concentration ?? 0.64, 0, 0.8, "concentration"),
    seam: range(input.seam ?? 13, 1, Math.min(100, Math.min(x, z) / 28), "seam"),
    slope: range(input.slope ?? 0.085, 0, 0.24, "slope"),
    equipment: range(input.equipment ?? 0.56, 0, 1, "equipment"),
    panelPitch: range(input.panelPitch ?? 128, 32, 512, "panelPitch"),
    power: range(input.power ?? 0, 0, 1, "power"),
    spanInterval: interval,
  };
}
export type Survey = ReturnType<typeof survey>;

/** A local integer avalanche rather than a shared RNG cursor; removing a
 * fitting at a coarser LOD never changes its neighbours or the plot split.
 * @param seed - Integer survey key. @param k - Structural sub-key.
 * @returns Stable variate in [0,1) over all unsigned 32-bit patterns. */
export function unit(seed: number, k: number): number {
  let v = Math.imul(k ^ seed, 0x9e3779b1);
  v = Math.imul(v ^ (v >>> 16), 0x21f0aaad);
  v = Math.imul(v ^ (v >>> 15), 0x735a2d97);
  return ((v ^ (v >>> 15)) >>> 0) / 0x100000000;
}

/** @param x - Min X. @param z - Min Z. @param u - Max X. @param v - Max Z.
 * @returns Corners in positive signed area order when viewed on the XZ plan. */
export function rect(x: number, z: number, u: number, v: number): PlanPoint[] {
  return [
    [x, z],
    [u, z],
    [u, v],
    [x, v],
  ];
}

/** @param ring - Non-empty convex loop. @returns Interior point for homothetic
 * insets, not an areal centroid. Equal weights keep it strictly inside. */
export function centre(ring: readonly PlanPoint[]): PlanPoint {
  let x = 0,
    z = 0;
  for (const p of ring) {
    x += p[0];
    z += p[1];
  }
  return [x / ring.length, z / ring.length];
}

/** @param ring - Exterior. @param scale - Fraction retained.
 * @returns Similar, concentric polygon; corresponding side faces stay planar. */
export function inset(ring: readonly PlanPoint[], scale: number): PlanPoint[] {
  const [x, z] = centre(ring);
  return ring.map(([u, v]) => [x + (u - x) * scale, z + (v - z) * scale]);
}
