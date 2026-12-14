import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../shared/facets";
import {
  centre,
  inset,
  rect,
  unit,
  type Deck,
  type TerrainPad,
  type PlanPoint,
  type Span,
  type Survey,
} from "./survey";
import type { LandPlan } from "./terraces";
import { finishTerrain, type Finish } from "./skin";

/** @param p - East/north position. @param y - Deck elevation. */
const at = ([x, z]: PlanPoint, y: number): Vec3 => [x, y, z];
/** @param a - First end. @param b - Second end. @param f - Fraction along the edge. */
const between = (a: PlanPoint, b: PlanPoint, f: number): PlanPoint => [
  a[0] + f * (b[0] - a[0]),
  a[1] + f * (b[1] - a[1]),
];
const up: Vec3 = [0, 1, 0];

/** Shared two-pass pack writer: allocation is exact, repeated slots coalesce
 * by material without giving up a station's independent picking identity. */
class Land extends Facets<Survey, Finish> {
  /** Top-only closure. The underside of an embedded terrace is not visible.
   * @param name - Stable child role. @param ring - Convex polygon.
   * @param y - Flat top. @param paint - Horizontal material. */
  cap(name: string, ring: readonly PlanPoint[], y: number, paint: Finish) {
    this.owner = name;
    const first = ring[0];
    if (!first) return;
    for (let j = 2; j < ring.length; j++) {
      const a = ring[j - 1],
        b = ring[j];
      if (a && b) this.face(paint, up, at(first, y), at(a, y), at(b, y));
    }
  }

  /** Frustum between concentric, corresponding loops. A positive plan loop
   * has its interior on the left, so (dz,0,-dx) points out. Facets derives
   * final normals and CCW signs from each physical plate, including slope.
   * @param name - Wall occurrence. @param lower - Bottom loop.
   * @param upper - Matching rim. @param low - Bottom Y. @param high - Top Y.
   * @param paint - Material of this band. */
  band(
    name: string,
    lower: readonly PlanPoint[],
    upper: readonly PlanPoint[],
    low: number,
    high: number,
    paint: Finish,
  ) {
    this.owner = name;
    for (const [i, a] of lower.entries()) {
      const b = lower.at(i - 1),
        c = upper.at(i - 1),
        d = upper[i];
      if (!b || !c || !d) continue;
      this.face(
        paint,
        [a[1] - b[1], 0, b[0] - a[0]],
        at(b, low),
        at(a, low),
        at(d, high),
        at(c, high),
      );
    }
  }

  /** @param pad - Exact building support. Never round the corners under a
   * rectangular footprint. Recess the bearing skirt, not the top surface. */
  mount(pad: TerrainPad) {
    const { x, y, z, width, depth } = pad;
    const rim = rect(x - width / 2, z - depth / 2, x + width / 2, z + depth / 2);
    const low = this.params.baseY;
    const lip = Math.min(9, (y - low) * 0.09);
    const name = "city.land.pad." + pad.id;
    const foot = inset(rim, 1 - this.params.slope);
    this.cap(name + ".plaza", rim, y, "pearl");
    if (this.level === 2) {
      this.band(name + ".retainer", foot, rim, low, y, "concrete");
      return;
    }
    const edge = inset(rim, 1 - this.params.slope * 0.3);
    this.band(name + ".retainer", foot, edge, low, y - lip, "concrete");
    this.band(name + ".flange", edge, rim, y - lip, y, "bronze");
    if (this.level === 0) {
      // Two discontinuous seams below the parapet, never over an attachment.
      this.lamps(name, ringPair(rim, edge, 0.3), y - 0.3 * lip, lip * 0.26, "line");
    }
  }

  /** @param name - Location. @param ring - Perimeter aligned with the fascia.
   * @param y - Optical centre. @param h - Height. @param paint - Emissive lens. */
  lamps(name: string, ring: readonly PlanPoint[], y: number, h: number, paint: Finish) {
    for (const [i, a] of ring.entries()) {
      const b = ring.at(i - 1);
      if (!b) continue;
      const dx = a[0] - b[0],
        dz = a[1] - b[1],
        length = Math.hypot(dx, dz);
      if (length < 18) continue;
      // Lens projects 35 cm from the wall to separate real external geometry
      // from the fascia under a kilometre-scale camera depth range.
      const nx = dz / length,
        nz = -dx / length;
      const lens = (f: number): PlanPoint => [b[0] + dx * f + nx * 0.35, b[1] + dz * f + nz * 0.35];
      const left = lens(0.23),
        right = lens(0.47);
      this.owner = name + ".strip." + String(i);
      this.face(
        paint,
        [nx, 0, nz],
        at(left, y - h / 2),
        at(right, y - h / 2),
        at(right, y + h / 2),
        at(left, y + h / 2),
      );
    }
  }

  /** Tile a convex top with separate raised banks, not a facade-sized
   * impostor. Bilinear interpolation is a convex combination of all four
   * corners, so even a skewed cut cannot put casings over the avenue.
   * @param name - Deck equipment address. @param ring - Cyclic quadrilateral.
   * @param key - Structural key. @param y - Base of the upper workshops. */
  workshops(name: string, ring: readonly PlanPoint[], key: number, y: number) {
    const { seed, relief } = this.params;
    if (ring.length !== 4) return;
    // Vary rib direction while preserving cyclic winding.
    const start = Math.floor(unit(seed, key + 5) * 4);
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => ring[(i + start) % 4]);
    if (!a || !b || !c || !d) return;
    const cell = (u: number, v: number) => between(between(a, b, u), between(d, c, u), v);
    const rows = 1 + Math.floor(unit(seed, key + 6) * 3);
    for (let r = 0; r < rows; r++) {
      const n = key + 10 + r * 37;
      const cols = 2 + Math.floor(unit(seed, n) * 2);
      for (let i = 0; i < cols; i++) {
        const k = n + 1 + 6 * i;
        const cx = (i + 0.5) / cols,
          cz = (r + 0.5) / rows;
        const w = (0.19 + unit(seed, k) * 0.26) / cols,
          h = (0.14 + unit(seed, k + 1) * 0.31) / rows;
        const corner = (u: number, v: number) => cell(cx + u * w, cz + v * h);
        const id = name + ".bank." + String(r) + "." + String(i);
        const f = unit(seed, k + 2);
        const level = y + relief * (0.021 + 0.055 * unit(seed, k + 3));
        // An occasional octagonal guide well breaks the rhythm of the run;
        // its ring, collar and throat are visible from above as separate stock.
        const well = f > 0.87;
        const base = well
          ? Array.from({ length: 8 }, (_, j) => {
              const angle = (j * Math.PI) / 4;
              return corner(Math.cos(angle), Math.sin(angle));
            })
          : [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
        const top = inset(base, 0.76 + unit(seed, k + 4) * 0.22);
        this.band(id + ".sill", base, top, y, level, f < 0.3 ? "bronze" : "concrete");
        this.cap(id + ".hood", top, level, f < 0.4 ? "pearl" : f < 0.72 ? "grey" : "skin");
        if (well) this.cap(id + ".throat", inset(top, 0.73), level + 0.21, "girders");
        else if (f < 0.54) {
          // Directional assembly lights on the top plane are seen at night
          // even when the undercuts hide the vertical service strips.
          const u = 0.65 + 0.2 * unit(seed, k + 5);
          this.cap(
            id + ".slot",
            [
              corner(-0.58, 0.4),
              corner(0.58, 0.4),
              corner(0.58, u - 0.17),
              corner(-0.58, u - 0.17),
            ],
            level + 0.22,
            f < 0.22 ? "beacon" : "girders",
          );
        }
      }
    }
  }

  /** Hoist houses, intake screens and cladding sit below any authored plane.
   * @param deck - Convex cell. @param key - Independent statistical sample.
   * @param dense - Admitted to the central district's machinery budget. */
  terrace(deck: Deck, key: number, dense: boolean) {
    const { ring, y, id } = deck;
    const { slope, seed, baseY, relief, equipment } = this.params;
    const phase = unit(seed, key);
    const skin = phase < 0.3 ? "skin" : phase < 0.71 ? "grey" : "pearl";
    const base = inset(ring, 1 - slope);
    this.band(id + ".retainer", base, ring, baseY, y, "concrete");
    this.cap(id + ".plate", ring, y, skin);
    if (this.level === 2) return;
    const roof = inset(ring, 0.52 + 0.4 * unit(seed, key + 1));
    const roofY = y + relief * (0.023 + unit(seed, key + 2) * 0.055);
    const fitted = unit(seed, key + 3) < equipment;
    if (fitted) {
      const alias = id + ".intake";
      this.band(alias + ".baffle", roof, roof, y, roofY, "girders");
      this.cap(alias + ".housing", roof, roofY, phase < 0.53 ? "pearl" : "skin");
      if (this.level === 0 && phase < 0.58)
        this.lamps(
          alias,
          roof,
          y + (roofY - y) * 0.5,
          (roofY - y) * 0.26,
          phase < 0.28 ? "beacon" : "line",
        );
    }
    if (this.level === 0 && dense && unit(seed, key + 4) < Math.min(1, equipment * 1.7))
      this.workshops(id, fitted ? roof : ring, key, fitted ? roofY : y);
  }

  /** @param span - Matched abutments from the signed station planner. */
  bridge(span: Span) {
    const {
      id,
      ends: [a, b],
      levels: [ya, yb],
      width,
    } = span;
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[1] - a[1]) / dist,
      dz = (a[0] - b[0]) / dist;
    /** @param t - Longitudinal 0…1. @param off - Lateral metres. @param h - Local height. */
    const corner = (t: number, off: number, h: number): Vec3 => [
      a[0] + t * (b[0] - a[0]) + dx * off,
      ya + (yb - ya) * t + h,
      a[1] + t * (b[1] - a[1]) + dz * off,
    ];
    const r = width / 2,
      h = width * 0.25;
    this.owner = id + ".deck";
    this.face("grey", up, corner(0, -r, 0), corner(0, r, 0), corner(1, r, 0), corner(1, -r, 0));
    this.owner = id + ".soffit";
    this.face(
      "girders",
      [0, -1, 0],
      corner(0, -r, -h),
      corner(0, r, -h),
      corner(1, r, -h),
      corner(1, -r, -h),
    );
    for (const s of [-1, 1]) {
      this.owner = id + ".girder." + String(s);
      this.face(
        "silver",
        [s * dx, 0, s * dz],
        corner(0, s * r, 0),
        corner(1, s * r, 0),
        corner(1, s * r, -h),
        corner(0, s * r, -h),
      );
      if (this.level > 0) continue;
      this.owner = id + ".lamp." + String(s);
      this.face(
        "beacon",
        [s * dx, 0, s * dz],
        corner(0.12, s * (r + 0.24), -0.17 * h),
        corner(0.88, s * (r + 0.24), -0.17 * h),
        corner(0.88, s * (r + 0.24), -0.52 * h),
        corner(0.12, s * (r + 0.24), -0.52 * h),
      );
    }
  }
}

/** @param a - First loop. @param b - Corresponding second loop.
 * @param f - Fraction along a wall generator. */
function ringPair(a: readonly PlanPoint[], b: readonly PlanPoint[], f: number): PlanPoint[] {
  return a.map((p, i) => between(p, b[i] ?? p, f));
}

/** @param input - Resolved controls. @param plan - Surveyed topology.
 * @returns Batches for this LOD only; no camera-dependent construction. */
export function fabricate(input: Survey, plan: LandPlan) {
  const writer = new Land("city.land", input, input.lod, 1);
  // Concentrate the bounded workshop allocation in the core, independently
  // of camera position, without increasing cost for larger scenes.
  const core = new Set(
    input.lod === 0
      ? plan.decks
          .filter((d) => d.ring.length === 4)
          .map((deck) => {
            const [x, z] = centre(deck.ring);
            return { deck, distance: (x / input.x) ** 2 + (z / input.z) ** 2 };
          })
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 192)
          .map((r) => r.deck)
      : [],
  );
  const batches = writer.build((w) => {
    w.cap("city.land.invert", plan.floor, input.baseY, "invert");
    for (const a of plan.avenues) {
      w.cap(a.id + ".guide", a.ring, a.y, "route");
      w.band(a.id + ".kerb", a.ring, a.ring, input.baseY, a.y, "girders");
    }
    for (const [i, d] of plan.decks.entries()) w.terrace(d, i * 131 + 7, core.has(d));
    for (const p of input.pads) w.mount(p);
    for (const span of plan.spans) w.bridge(span);
  });
  return finishTerrain(input, batches);
}
