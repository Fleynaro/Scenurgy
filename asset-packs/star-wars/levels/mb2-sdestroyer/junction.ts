import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Profile } from "./modules";
import { soffitModule, type Soffit } from "./systems";

/** Body for one joined ceiling circuit. Lens region and bay outline are
 * independently parameterized; they may be conjugated without painting
 * either corridor with a special-mode texture. */
export interface RunStrip {
  readonly id: string;
  readonly p: Profile;
  readonly lensY: number;
  readonly ceilingY: number;
}
export interface Junction {
  readonly ceiling: readonly Soffit[];
  readonly strips: readonly RunStrip[];
  readonly lights: NonNullable<GalleryStage["lights"]>;
  /** Independent source evidence points at the three passage stations. */
  readonly walkingCentreline: readonly Vec3[];
}

/** Apply the sole survey transform to measured profiles; the longer
 * approach has a slight ~2° join at X=4896 from the original survey
 * pitches, not a second corridor offset or an alignment shim. */
export function measuredJunction(scale: number, origin: Vec3): Junction {
  const tx = (x: number) => (x - origin[0]) * scale,
    ty = (y: number) => (y - origin[1]) * scale,
    tz = (z: number) => (z - origin[2]) * scale;
  const p = ([u, v, alo, ahi, blo, bhi]: Profile): Profile => [
    tx(u),
    tx(v),
    tz(alo),
    tz(ahi),
    tz(blo),
    tz(bhi),
  ];
  const point = (x: number, y: number, z: number): Vec3 => [tx(x), ty(y), tz(z)];
  const roof = (id: string, stock: Profile): Soffit => ({
    id: "structure.junction.roof." + id,
    p: p(stock),
    y: ty(208),
    thickness: 0.12,
  });
  const strip = (id: string, lens: Profile): RunStrip => ({
    id: "structure.junction.strip." + id,
    p: p(lens),
    lensY: ty(200),
    ceilingY: ty(208),
  });
  return {
    ceiling: [
      roof("entrance", [4608, 4672, 412, 604, 412, 604]),
      roof("splayed", [4672, 4896, 412, 604, 404, 604]),
      roof("return", [4896, 5088, 172, 604, 172, 604]),
    ],
    strips: [
      strip("inlet", [4672, 4984, 504, 520, 504, 520]),
      strip("return", [4984, 5000, 196, 520, 196, 520]),
    ],
    lights: [
      {
        id: "junction.strip.inlet",
        at: point(4828, 189, 512),
        color: 0xe4ebff,
        range: 6.4,
        intensity: 13.5,
      },
      {
        id: "junction.strip.return",
        at: point(4992, 189, 358),
        color: 0xe4ebff,
        range: 6.4,
        intensity: 13.5,
      },
    ],
    walkingCentreline: [point(4584, 8, 508), point(4992, 8, 508), point(4992, 8, 152)],
  };
}

/** Ceiling modules stay on finished floor datums. The two sides of a
 * fixture meet on an actual stock edge. No intersecting end cap or light
 * strip extends into the open walking space. */
export function junctionModule(w: Structure, plan: Junction, lod: Detail) {
  for (const s of plan.ceiling) soffitModule(w, s);
  for (const s of plan.strips) {
    const { id, p, lensY, ceilingY } = s;
    const delta = ceilingY - lensY;
    if (!(delta > 0.026)) throw new RangeError("No lamp backing clearance");
    // Face sits 0.013 m below its housing. Actual dimensions are led by
    // the source strips' 0.20 m cross section and aligned welded join.
    w.prism(
      id + ".housing",
      "frame",
      p,
      (u, v, d) => [u, lensY + 0.013 + d, v],
      delta - 0.013,
      false,
      false,
    );
    w.prism(id + ".lens", "diffuser", p, (u, v, d) => [u, lensY + d, v], 0.013, false, false);
    if (lod === 0) {
      const [a, b, c, d, e, f] = p;
      if (b - a > 0.5) {
        // Small separate drafting fasteners are in the dark material
        // alongside, never placed over the luminous source plane.
        const u = (a + b) / 2,
          v = 0.5 * (d + f),
          r = 0.028;
        w.prism(
          id + ".clip",
          "conduit",
          [u - r, u + r, v, v + 0.021, v, v + 0.021],
          (x, z, d) => [x, lensY + 0.024 + d, z],
          0.034,
          false,
          false,
        );
      } else if (Math.min(d - c, f - e) > 1) {
        const u = b,
          v = 0.25 * (c + d + e + f),
          r = 0.028;
        w.prism(
          id + ".clip",
          "conduit",
          [u, u + 0.021, v - r, v + r, v - r, v + r],
          (x, z, d) => [x, lensY + 0.024 + d, z],
          0.034,
          false,
          false,
        );
      }
    }
  }
}
