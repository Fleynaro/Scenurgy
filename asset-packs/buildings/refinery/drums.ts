import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Draft } from "../houses/draft";
import { Drum, pipe } from "../industrial/roundStock";
import type { Refinery, RefineryChild } from "./parameters";

/** Increase the number of meridians only at inspection distance.
 * Cardinal samples preserve radius and survey extents at every tier. */
class Barrel extends Drum {
  override readonly sides: number;
  /** @param d - Asset frame. @param id - Group key. @param x - Axis across lease.
   * @param z - Axis along lease. @param quality - Independent inspection setting. */
  constructor(d: Draft, id: string, x: number, z: number, quality: GalleryGeometryQuality) {
    super(d, id, x, z, []);
    this.sides =
      d.level === 2
        ? 12
        : d.level === 1
          ? 16
          : quality === "ultra"
            ? 64
            : quality === "high"
              ? 40
              : 24;
  }
}

/** @param vessel - World-space centre line and owner.
 * @param radius - Reach of the gallery fronts. @param h - Upper platform datum.
 * Both rails and the rungs belong to this drum. Beyond Near only the
 * platforms remain. Climbability is not part of the scenery contract. */
function ladder(vessel: Drum, radius: number, h: number) {
  const { d, id, x, z } = vessel;
  const opts = { parent: id },
    front = z + radius;
  for (const side of [-1, 1])
    d.box(
      id + ".stile" + String(side),
      "LadderRail",
      "panel",
      [x + 0.28 * side, h / 2, front],
      [0.065, h, 0.09],
      opts,
    );
  const count = Math.min(48, Math.floor(h / 0.42));
  for (let i = 0; i < count; i++)
    d.box(
      id + ".rung" + String(i),
      "LadderRung",
      "rail",
      [x, ((i + 0.5) * h) / count, front],
      [0.56, 0.048, 0.06],
      opts,
    );
}

/** @param d - Site survey. @param p - Admitted art direction. @param c - Physical
 * storage bay. @param quality - Device profile. A narrow bay must shorten a tank as well as reduce its diameter
 * or the yard starts reading as another row of tall industrial columns. */
export function tank(d: Draft, p: Refinery, c: RefineryChild, quality: GalleryGeometryQuality) {
  const { id, x, z } = c;
  d.group(id, "StorageTank", [x, 0, z], "building");
  const u = new Barrel(d, id, x, z, quality);
  const r = Math.min(Math.min(c.width, c.depth) / 2 - 0.6, p.tankRadius),
    h = Math.min(r * 1.24, p.tankHeight) * (0.94 + 0.06 * d.random(id + ".wall")),
    rise = p.tankRoof === "flat" ? 0.08 : p.tankRoof === "cone" ? r * 0.24 : r * 0.084;
  // The band replaces a run of the drum, rather than floating on an
  // unrelated cylinder. Its upper and lower courses meet at the same vertices.
  const bottom = 0.23,
    belt = h * p.band,
    edge = bottom + h * 0.91;
  u.shell(".base", "Foundation", "stone", 0, bottom, r + 0.22, r + 0.18, true);
  u.shell(".skin", "TankShell", "trim", bottom, h * 0.91 - belt, r);
  if (belt > 0) u.shell(".stripe", "TankShell", "accent", edge - belt, belt, r);
  u.shell(".skin", "TankShell", "trim", edge, 0.09 * h, r);
  const top = h + bottom,
    lip = p.tankRoof === "flat" ? r : r * 0.23;
  u.shell(".roof", "TankRoof", "metal", top, rise, r, lip, true);
  if (d.level === 2) return;
  u.shell(".rim", "StiffeningRing", "panel", top - 0.12, 0.14, r + 0.07, r + 0.07);
  u.shell(".hatch", "TankRoof", "dark", top + rise, 0.21, 0.48, 0.48, true);
  if (d.level) return;
  // Never draw a false ladder or a free-floating landing without the other.
  if (p.ladders) {
    const opts = { parent: id };
    ladder(u, r + 0.23, top + 0.92);
    // Run to the flat crown of the lid. The walking strip is a beam
    // parallel to the roof slope and the two rails share its end points.
    // This follows even the smallest tank down to its ladder landing.
    if (p.walkways) {
      const inner = p.tankRoof === "flat" ? 0.47 : lip,
        outer = r - 0.16,
        slope = p.tankRoof === "flat" ? 0 : rise / (r - inner);
      const y1 = top + rise + 0.061,
        y2 = y1 - (outer - inner) * slope;
      d.beam(
        id + ".walk",
        "Deck",
        "panel",
        [x, y1, z + inner],
        [x, y2, z + outer],
        0.13,
        0.97,
        opts,
      );
      const supports = Math.max(1, Math.ceil((outer - inner) / 3.8));
      for (const side of [-1, 1]) {
        const line = x + side * 0.446;
        const stem = id + ".walk" + String(side);
        d.beam(
          stem + ".rail",
          "Handrail",
          "accent",
          [line, y1 + 0.89, z + inner],
          [line, y2 + 0.89, z + outer],
          0.052,
          0.052,
          opts,
        );
        for (let j = 0; j <= supports; j++) {
          const t = j / supports;
          d.box(
            stem + ".post" + String(j),
            "GuardPost",
            "metal",
            [line, y1 + (y2 - y1) * t + 0.445, z + inner + (outer - inner) * t],
            [0.056, 0.89, 0.056],
            opts,
          );
        }
      }
    }
    d.box(id + ".landing", "Deck", "rail", [x, top, z + r - 0.27], [1.74, 0.12, 1.1], opts);
    for (const side of [-1, 1]) {
      const gx = x + side * 0.8,
        tag = id + ".guard" + String(side);
      for (const end of [-1, 1])
        d.box(
          tag + ".end" + String(end),
          "GuardPost",
          "rail",
          [gx, top + 0.45, z + r - 0.27 + end * 0.5],
          [0.06, 0.9, 0.06],
          opts,
        );
      d.box(
        tag + ".grip",
        "Handrail",
        "accent",
        [gx, top + 0.9, z + r - 0.27],
        [0.062, 0.065, 1.08],
        opts,
      );
    }
  }
  const rings = Math.floor(h / 3.5);
  for (let i = 0; i < rings; i++)
    u.shell(
      ".ring" + String(i),
      "StiffeningRing",
      "metal",
      bottom + (h * 0.55 * (i + 1)) / (rings + 1),
      0.067,
      r + 0.03,
    );
}

/** @param vessel - Owning column. @param reach - Catwalk half-span.
 * @param height - Clear walking datum. @param index - Stable storey ordinal.
 * The safety rail returns on three sides and leaves one access opening. */
function gallery(vessel: Drum, reach: number, height: number, index: number) {
  const { d, id, x, z } = vessel;
  const key = id + ".level" + String(index),
    opts = { parent: id };
  d.box(key, "Deck", "panel", [x, height - 0.085, z], [reach * 2, 0.17, reach * 2], opts);
  if (d.level) return;
  const half = reach - 0.045,
    top = height + 0.92;
  for (const s of [-1, 1]) {
    const front = x + s * half,
      side = z + s * half;
    d.box(
      key + ".guard" + String(s),
      "Handrail",
      "accent",
      [front, top, z],
      [0.063, 0.061, reach * 2],
      opts,
    );
    for (const t of [-1, 1])
      d.box(
        key + ".post" + String(s) + "." + String(t),
        "GuardPost",
        "metal",
        [x + t * half, height + 0.46, side],
        [0.06, 0.92, 0.06],
        opts,
      );
    d.box(
      key + ".return" + String(s),
      "Handrail",
      "accent",
      [x + (s * (half + 0.34)) / 2, top, z + half],
      [half - 0.34, 0.061, 0.06],
      opts,
    );
    d.box(
      key + ".lip" + String(s),
      "GuardPost",
      "metal",
      [x + s * 0.34, height + 0.46, z + half],
      [0.055, 0.92, 0.06],
      opts,
    );
  }
  d.box(key + ".rear", "Handrail", "accent", [x, top, z - half], [2 * half, 0.061, 0.06], opts);
}

/** @param d - Site survey. @param p - Scalar controls.
 * @param parent - Enclosing row. @param cell - Subdivision inside the row, excluding the pipe bridge.
 * @param quality - Device profile. Primary and secondary silhouettes have separate plinths. Their
 * profile is a visual language only. Neither part is an exhaust stack. */
export function column(
  d: Draft,
  p: Refinery,
  cell: RefineryChild,
  parent: string,
  quality: GalleryGeometryQuality,
) {
  const { id, z, width, depth } = cell;
  const companion = d.random(id + ".pair") < p.companions;
  const x = cell.x - (companion ? width * 0.129 : 0);
  const r = Math.min(depth * 0.286, width * (companion ? 0.21 : 0.315), p.columnRadius);
  const reach = r + Math.min(r * 0.52, 0.98);
  const height = p.columnHeight * (1 - p.skyline * 0.51 * d.random(id + ".height"));
  const opts = { parent: id };
  d.group(id, "ServiceTower", [x, 0, z], parent);
  const u = new Barrel(d, id, x, z, quality);
  // The frame narrows above its first galleries. Keep the cover and
  // beacons in registration with this neck even in the coarsest projection.
  const neck = r * (p.profile === "straight" ? 1 : p.profile === "taper" ? 0.7 : 0.61);
  const shoulder = height * (p.profile === "stepped" ? 0.52 : 0.11);
  const rise = height * (p.profile === "taper" ? 0.8 : 0.065);
  const crown = height - Math.min(height * 0.06, 0.4 * neck);
  u.shell(".pad", "Foundation", "stone", 0, 0.42, r + 0.25, r + 0.25, true);
  u.shell(".barrel", "TowerShell", "metal", 0.42, shoulder - 0.42, r);
  u.shell(".collar", "TowerShell", "metal", shoulder, rise, r, neck);
  u.shell(".neck", "TowerShell", "metal", shoulder + rise, crown - shoulder - rise, neck);
  u.shell(".cap", "TowerHead", "trim", crown, height - crown, neck, neck * 0.57, true);
  if (companion) {
    const otherX = cell.x + 0.34 * width,
      second = id + ".drum",
      other = new Barrel(d, second, otherX, z, quality);
    const h = height * (0.25 + 0.28 * d.random(id + ".small")),
      radius = Math.min(r * 0.76, width * 0.128);
    d.group(second, "Silo", [otherX, 0, z], id);
    other.shell(".pad", "Foundation", "stone", 0, 0.28, radius + 0.15, radius + 0.15, true);
    other.shell(".wall", "SiloBarrel", "trim", 0.28, h - 0.28, radius);
    other.shell(".cap", "TowerHead", "panel", h, radius * 0.5, radius, radius * 0.59, true);
    if (d.level < 2)
      other.shell(".belt", "StiffeningRing", "accent", h * 0.72, 0.28, radius + 0.045);
  }
  if (d.level === 2) return;
  const top = height * 0.89;
  // Tight low variants carry fewer levels rather than intersecting handrails.
  const levels = Math.max(1, Math.min(p.platforms, Math.floor(top / 2.35)));
  for (let i = 1; i <= levels; i++) gallery(u, reach, (top * i) / levels, i);
  if (p.lighting > 0)
    d.box(
      id + ".beacon",
      "ObstructionLight",
      "light",
      [x, height + 0.13, z],
      [0.25, 0.26, 0.25],
      opts,
    );
  if (d.level) return;
  if (p.ladders) ladder(u, reach, top + 0.94);
  for (const side of [-1, 1]) {
    const line = x + side * (reach - 0.18);
    pipe(
      d,
      id,
      ".riser" + String(side),
      side < 0 ? "trim" : "metal",
      [line, 0, z],
      top + 0.32,
      0.11,
      1,
    );
    pipe(
      d,
      id,
      ".tie" + String(side),
      "metal",
      [Math.min(line, x), top + 0.32, z],
      Math.abs(line - x),
      0.11,
      0,
    );
  }
}
