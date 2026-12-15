import type { GalleryGeometryQuality, GalleryModel, GalleryPlumeOutlet } from "@scenurgy/asset-sdk";
import type { Draft, Finish } from "../../houses/draft";
import { Drum } from "../roundStock";
import type { ChimneyParameters } from "./parameters";

/** Local authoring data consumed by one shared renderer pool. Rebase origin
 * with the asset transform. The owner is the real rim, not the bounding box.
 * Never instantiate a particle system, texture or timer in a site builder. */
export type Outlet = GalleryPlumeOutlet;
export type IndustrialView = GalleryModel;
type Stack = Omit<ChimneyParameters, "annex">;

/** Preserve the cardinal vertices at every tier; all rails and fixtures
 * have their own station counts so a smoother curve never changes identity.
 * Rounds use the native Industrial writer, not a new renderer or mesh. */
export class Flue extends Drum {
  override readonly sides: number;
  constructor(d: Draft, id: string, x: number, z: number, quality: GalleryGeometryQuality) {
    super(d, id, x, z, []);
    this.sides =
      d.level === 2
        ? 12
        : d.level === 1
          ? 20
          : quality === "ultra"
            ? 80
            : quality === "high"
              ? 56
              : 36;
  }
  /** @param key - Construction address relative to this assembly.
   * @param role - Surface stock. @param y - Elevation in site metres.
   * @param inside - Bore radius. @param outside - Outer radius.
   * @param down - Orient the underside instead of the upper walk.
   * The opening stays genuinely clear; a disk would obscure the outlet. */
  ring(key: string, role: Finish, y: number, inside: number, outside: number, down = false) {
    for (let j = 0; j < this.sides; j++)
      this.d.face(
        this.id + key,
        "TowerRim",
        role,
        [0, down ? -1 : 1, 0],
        [
          this.at(j, y, inside),
          this.at(j, y, outside),
          this.at(j + 1, y, outside),
          this.at(j + 1, y, inside),
        ],
        { parent: this.id },
      );
  }
  /** @param y - Height of the visible lip. @param inner - Opening radius.
   * @param rate - Independent activity. @param shade - Grey mixing.
   * @param drift - Coupling to scene wind. @returns The emitter owned
   * by this specific rim, or none for a dormant site. */
  outlets(y: number, inner: number, rate: number, shade: number, drift: number): Outlet[] {
    return rate > 0
      ? [
          {
            part: this.id + ".rim",
            origin: [this.x, y, this.z],
            radius: inner * 0.84,
            rate,
            shade,
            drift,
            seed: Math.floor(this.d.random(this.id + ".plume") * 0x100000000),
          },
        ]
      : [];
  }
}

/** @param u - Stack meridian. @param key - Individual gallery.
 * @param y - Deck level. @param r - Actual tapered radius at that level.
 * The rail is a closed polygon with fixed member addresses independent
 * of mortar tessellation. The disk is intentionally annular around the barrel. */
function walkway(u: Flue, key: string, y: number, r: number) {
  const { d, id } = u,
    edge = r + 0.74;
  u.shell(key, "InspectionRing", "dark", y - 0.13, 0.13, edge);
  u.ring(key, "dark", y, r, edge);
  u.ring(key, "dark", y - 0.13, r, edge, true);
  if (d.level) return;
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i * u.sides) / count,
      b = ((i + 1) * u.sides) / count;
    const prefix = id + key + "." + String(i),
      options = { parent: id };
    d.beam(
      prefix + ".post",
      "LadderRail",
      "rail",
      u.at(a, y, edge - 0.07),
      u.at(a, y + 1, edge - 0.07),
      0.072,
      0.072,
      options,
    );
    d.beam(
      prefix + ".rail",
      "Handrail",
      "rail",
      u.at(a, y + 1, edge - 0.07),
      u.at(b, y + 1, edge - 0.07),
      0.07,
      0.07,
      options,
    );
    if (i % 2 === 0)
      d.beam(
        prefix + ".bracket",
        "KneeBrace",
        "dark",
        u.at(a, y - 0.78, r),
        u.at(a, y - 0.11, edge - 0.08),
        0.1,
        0.1,
        options,
      );
  }
}

/** @param u - Standalone or campus stack.
 * @param p - Editable physical and art pins. @param height - Installed height.
 * @returns Only this leaf's optional local outlet. The same geometry is
 * used when plume strength changes. Belts are actual axial courses, never
 * overlapping coplanar paint. A recessed liner and return close the crown. */
export function chimney(u: Flue, p: Stack, height = p.stackHeight): Outlet[] {
  const { d, id, x, z } = u,
    base = p.stackRadius;
  const foot = Math.min(1.35, 0.09 * height),
    top = base * (1 - p.stackTaper * 0.55);
  const lip = Math.min(0.8, 0.036 * height),
    end = height - lip;
  const installed = (t: number) => foot + t * (end - foot),
    radius = (t: number) => base + (top - base) * t;
  const outer = top * (1 + 0.19 * p.stackRim),
    inner = top * 0.81;
  d.group(id, "Chimney", [x, 0, z], "building");
  const parent = { parent: id };
  d.box(id + ".foot", "Foundation", "floor", [x, foot / 2, z], [2.4 * base, foot, 2.4 * base], {
    ...parent,
    solid: true,
  });
  const coat: Finish =
    p.stackPattern === "dark"
      ? "dark"
      : p.stackPattern === "brick"
        ? "brick"
        : p.stackPattern === "metal"
          ? "metal"
          : "plaster";
  /** @param name - Course identity. @param paint - Resolved coating.
   * @param a - Start fraction. @param b - End fraction. Skip only the
   * absent pale foot when the first stripe starts directly on grade. */
  function course(name: string, paint: Finish, a: number, b: number) {
    if (b > a)
      u.shell(name, "Flue", paint, installed(a), installed(b) - installed(a), radius(a), radius(b));
  }
  if (p.stackPattern === "striped") {
    course(".barrel", coat, 0, p.stackStart);
    const rows = p.stackBands * 2 - 1;
    const t = (n: number) => p.stackStart + ((1 - p.stackStart) * n) / rows;
    for (let i = 0; i < rows; i++)
      course(".belt" + String(i), i % 2 === 0 ? "tile" : coat, t(i), t(i + 1));
  } else course(".barrel", coat, 0, 1);
  // The platform hardware is shed in the distance, not the opening or
  // its identity. A dark return recessed by two diameters stands in for
  // the inaccessible lower shaft, not for a cap across the mouth.
  const lining = Math.min((height - foot) * 0.36, top * 4);
  u.shell(".rim", "ChimneyCrown", "dark", end, lip, top, outer);
  u.ring(".rim", "dark", height, inner, outer);
  u.shell(".lining", "FlueLining", "dark", height - lining, lining, inner, inner, false, true);
  u.shell(".baffle", "FlueLining", "dark", height - lining - 0.08, 0.08, inner, inner, true);
  if (d.level < 2) {
    for (let i = 0; i < p.platforms; i++) {
      const t = 1 - 0.115 - i * (0.7 / Math.max(1, p.platforms - 1));
      walkway(u, ".gallery" + String(i), installed(t), radius(t));
    }
    if (p.ladder) {
      const r = (t: number) => radius(t) + 0.19;
      for (const s of [-1, 1])
        d.beam(
          id + (s < 0 ? ".left" : ".right"),
          "LadderRail",
          "rail",
          [x + s * 0.26, foot, z + r(0)],
          [x + s * 0.26, end, z + r(1)],
          0.082,
          0.082,
          parent,
        );
      if (!d.level) {
        const n = Math.ceil((end - foot) / 0.44);
        for (let j = 1; j < n; j++)
          d.box(
            id + ".rung" + String(j),
            "LadderRung",
            "metal",
            [x, installed(j / n), z + r(j / n)],
            [0.55, 0.052, 0.065],
            parent,
          );
      }
    }
  }
  if (p.beacons > 0)
    for (let j = 0; j < 4; j++)
      d.box(
        id + ".marker" + String(j),
        "ObstructionLight",
        "light",
        u.at((j * u.sides) / 4, height + 0.087, (inner + outer) / 2),
        [0.19, 0.18, 0.19],
        parent,
      );
  return u.outlets(height, inner, p.smoke, p.shade, p.drift);
}
