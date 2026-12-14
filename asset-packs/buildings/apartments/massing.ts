import type { Apartment } from "./parameters";

/** One horizontal X,Z station in metres. All rings here have the interior on the right. */
export type Point = readonly [number, number];
/** A separately entered section. Upper-storey drift and twist are local to its fixed core. */
export interface Wing {
  /** Stable semantic root, independent of the render level. */ readonly id: string;
  /** Ground centre relative to the site reference. */ readonly center: Point;
  /** Right-handed rotation taking local street +Z to a site direction, radians. */ readonly yaw: number;
  /** Wing controls after constrained frontage and height distribution. */ readonly p: Apartment;
  /** One inner plaster boundary per floor, indexed from grade. */ readonly rings: readonly (readonly Point[])[];
}

/** @param point - Section XZ station. @param yaw - Right-handed radians.
 * @param center - Translation after rotation. @returns The same station in the site frame.
 * X rotates towards -Z under positive Y yaw, including when a wing faces the court. */
export function place([x, z]: Point, yaw: number, center: Point): Point {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [center[0] + x * c + z * s, center[1] + z * c - x * s];
}

/** @param ring - Convex clockwise vertices. @returns Directed edges closing the last corner. */
export function edges(ring: readonly Point[]): readonly (readonly [Point, Point])[] {
  return ring.map((a, i) => [a, ring[(i + 1) % ring.length] as Point] as const);
}

/** @param p - Section dimensions and curvature. @returns A clockwise, convex, centred
 * unit profile with one horizontal front edge centred exactly on the door. Half-step
 * sampling avoids an entrance split across two oblique facets at the north pole. */
function profile(p: Apartment): Point[] {
  const soft = p.footprint === "soft",
    ellipse = p.footprint === "oval" || p.footprint === "round";
  if (!soft && !ellipse)
    return [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ];
  const n = 4 * p.facets;
  // The superellipse |x|^k+|z|^k=1 interpolates from a near rectangle to an
  // ellipse. At 0.25 exponent the corners still have finite ledges and useful bays.
  const exponent = soft ? 0.25 + 0.75 * p.roundness : 1;
  const power = (v: number) => Math.sign(v) * Math.abs(v) ** exponent;
  // With many facets the street edge can become narrower than an entrance.
  // Its width is frontage * tan(halfAngle)^exponent. Invert that relation
  // to admit both parked leaves and piers. Redistribute the angular samples
  // within each quadrant so the revised polygon remains strictly convex.
  const frontage = p.footprint === "round" ? Math.max(p.width, p.depth) : p.width;
  const required = p.doorWidth * (p.interior ? 2 : 1) + 0.36;
  const halfAngle = Math.max(Math.PI / n, Math.atan((required / frontage) ** (1 / exponent)));
  const scale = power(Math.cos(halfAngle));
  return Array.from({ length: n }, (_, i) => {
    const quarter = Math.floor((i - 1) / p.facets);
    const j = i - 1 - quarter * p.facets;
    const angle =
      halfAngle === Math.PI / n
        ? (2 * Math.PI * (i - 0.5)) / n
        : (quarter * Math.PI) / 2 +
          halfAngle +
          (j * (Math.PI / 2 - 2 * halfAngle)) / (p.facets - 1);
    return [power(Math.sin(angle)) / scale, power(Math.cos(angle)) / scale];
  });
}

/** @param p - One wing's shape controls. @returns Storey outlines before wall thickness.
 * Fit the protected core using support functions. For an edge normal n the most
 * demanding corner of the 17 × 13 rectangle has support 8.5|nx|+6.5|nz|. Subtract
 * the translation and divide by edge support to get the minimum admissible scale.
 * The maximum over the half-spaces satisfies every corner simultaneously. */
export function outlines(p: Apartment): Point[][] {
  const unit = profile(p);
  const round = p.footprint === "round";
  const w = round ? Math.max(p.width, p.depth) : p.width;
  const d = round ? w : p.depth;
  return Array.from({ length: p.floors }, (_, i) => {
    const t = i / (p.floors - 1);
    // Stepping quantizes setbacks only. A continuous spiral can carry stepped terraces.
    const k = p.setbacks ? Math.floor(t * p.setbacks) / p.setbacks : t;
    const yaw = (p.twist * t * Math.PI) / 180;
    const shift: Point = [p.driftX * t, p.driftZ * t];
    const pulse = 1 + 0.105 * p.wave * Math.sin(2 * Math.PI * p.waveCycles * t);
    const base = unit.map(([x, z]) => place([(x * w) / 2, (z * d) / 2], yaw, [0, 0]));
    let scale = (1 - p.taper * k) * pulse;
    // Exterior-only towers may pinch further without cutting into occupied space.
    if (p.interior)
      for (const [a, b] of edges(base)) {
        const nx = a[1] - b[1],
          nz = b[0] - a[0];
        scale = Math.max(
          scale,
          (8.5 * Math.abs(nx) + 6.5 * Math.abs(nz) - nx * shift[0] - nz * shift[1]) /
            (nx * a[0] + nz * a[1]),
        );
      }
    return base.map(([x, z]): Point => [x * scale + shift[0], z * scale + shift[1]]);
  });
}

/** @param p - Admitted controls. @returns The maximal enclosing half-spans of one wing.
 * Reserve the entire twist sweep before placing neighbours. A moving wall needs
 * separation for two opposing balconies. Static party walls instead meet exactly. */
function envelope(p: Apartment) {
  let x = 0,
    z = 0;
  for (const ring of outlines(p))
    for (const [u, v] of ring) {
      x = Math.max(x, Math.abs(u));
      z = Math.max(z, Math.abs(v));
    }
  const margin =
    p.wallThickness +
    (p.twist || p.wave || p.driftX || p.driftZ || p.taper < 0 ? Math.max(2.4, p.ledge) : 0);
  return { x: x + margin, z: z + margin };
}

/** @param p - Complete building-level controls. @returns Independent entrance sections.
 * A row, its perpendicular returns and a reverse-facing row use the same planner.
 * All entrances face outward, so even a completely enclosed yard needs no fictitious
 * passage through somebody's flat. Each attached return owns a complete stair stack. */
export function wings(p: Apartment): Wing[] {
  const { footprint: f, sections: n } = p,
    court = f === "courtyard",
    double = court || f === "u";
  const row: Wing[] = [];
  // In a closed block the end sections must leave a positive court after the
  // two return depths are deducted. Share the required extra width evenly.
  const width = double
    ? Math.max(p.width, (2 * p.depth + p.gap + 2 * p.wallThickness) / n)
    : p.width;
  const main = { ...p, width };
  const { x, z } = envelope(main);
  const step = 2 * x + (f === "towers" ? p.gap : 0);
  const span = (n - 1) * step + 2 * x;
  const arm = { ...p, floors: Math.max(2, Math.round(p.floors * p.wingFloors)) };
  const side = envelope(arm);
  const offset = court ? z + side.x : f === "ell" || f === "u" ? side.x : 0;
  /** @param spec - Row or return recipe. @param center - Its reserved centre.
   * @param yaw - Street-facing orientation. @param fraction - Skyline rank, from 0 to 1.
   * Height loss is bounded to keep every section a multi-storey residential address. */
  function add(spec: Apartment, center: Point, yaw: number, fraction: number) {
    const q = {
      ...spec,
      floors: Math.max(2, Math.round(spec.floors * (1 - 0.68 * p.asymmetry * fraction))),
    };
    row.push({ id: "w" + String(row.length), center, yaw, p: q, rings: outlines(q) });
  }
  for (let i = 0; i < n; i++) {
    const rank = i / Math.max(1, n - 1),
      station = (i - (n - 1) / 2) * step;
    // Alternate a shallow plan rebate without breaking the common party wall.
    const stagger = f === "zigzag" ? (i % 2 === 0 ? -0.32 : 0.32) * z : 0;
    add(main, [station, offset + stagger], 0, rank);
  }
  if (f === "ell" || double) {
    for (const sign of double ? [-1, 1] : [-1])
      add(
        arm,
        [sign * (span / 2 - side.z), offset - z - side.x],
        (sign * Math.PI) / 2,
        sign > 0 ? 1 : 0,
      );
    if (court)
      for (let i = 0; i < n; i++)
        add(main, [(i - (n - 1) / 2) * step, -offset], Math.PI, 1 - i / Math.max(1, n - 1));
  }
  if (f === "cross") {
    // A four-arm court composition retains the central +Z entrance by leaving
    // a walkable forecourt between the perpendicular bar and its satellite.
    for (const sign of [-1, 1]) {
      add(arm, [sign * (span / 2 + side.z), 0], (sign * Math.PI) / 2, 0.5);
      add(arm, [0, sign * (z + side.z + (sign > 0 ? p.gap : 0))], sign > 0 ? 0 : Math.PI, 1);
    }
  }
  return row;
}
