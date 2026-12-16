import { checked } from "./checked";
import type { Vec3 } from "@scenurgy/contracts";
import { type Finish, type LoftStock, loft, quad } from "./loft";
import { stationAt, type Detail } from "./surface";

// [longitudinal Z, half beam, height of the folded lip, outside thickness]
// measured in drawing units, one hundredth of the cowl-to-bow dimension.
// These are sculptural controls, not metre measurements of a physical ship.
const visor = [
  [-50, 0.12, 5.18, 0.07],
  [-49.82, 1.96, 5.17, 0.55],
  [-49.34, 4.11, 5.15, 1.04],
  [-47.96, 6.96, 5.25, 1.6],
  [-45.61, 9.5, 5.18, 2.16],
  [-42.34, 11.08, 5.15, 2.45],
  [-39.88, 12.8, 5.19, 2.59],
  [-37.26, 14.31, 4.75, 2.89],
  [-34.43, 13.96, 3.28, 3.82],
  [-31.77, 11.86, 2.84, 2.96],
  [-28, 6.43, 2.37, 2],
] as const;
const spoon = [
  [-49.32, 0.1, 4.82, 0.07],
  [-49.06, 1.42, 4.89, 0.36],
  [-48, 2.87, 5.06, 0.73],
  [-43.48, 4.29, 5.12, 1.13],
  [-39.89, 6.11, 4.48, 1.68],
  [-36.05, 6.23, 3.22, 2.67],
  [-33, 3.73, 2.42, 1.23],
] as const;
const mantle = [
  [-42.46, 3.54, 7.1, 2.72],
  [-40.68, 3.88, 7.26, 2.84],
  [-34.31, 4.01, 7.58, 3.46],
  [-26.11, 3.68, 7.89, 3.32],
  [-21.22, 3.24, 7.95, 2.6],
  [-17.27, 2.02, 7.75, 1.66],
  [-15.76, 0.11, 7.6, 0.18],
] as const;

/** Keep the rounded rear lip distinct from the paired engine apertures.
 * The upper cowl overhangs the short outer nacelles; the longer centre
 * pair is cradled by a narrower keel. No cylindrical object forms the hull.
 * @param stock - Batched geometry writer.
 * @param lod - Distance tier. @param density - Near sampling multiplier.
 * @param reach - Visually exposes or shelters the drive bank, 0..1. */
export function stern(stock: LoftStock, lod: Detail, density: number, reach: number) {
  const n = (a: number, b: number, c: number) =>
    lod === 0 ? Math.round(a * density) : lod === 1 ? b : c;
  const pi = Math.PI;
  // Edge radii come from the two different overhangs seen astern:
  // the upper visor rolls back into both wing roots, but the lower spoon
  // is only wide enough to sit between the outer optical discs.
  for (const side of [1, -1]) {
    const upper = side === 1;
    const name = upper ? "upper-cowl" : "lower-jaw";
    const rim = (z: number, t: number): Vec3 => {
      // t=0 is the outboard edge. A flat lower face lines the recess;
      // the broad outside rolls tangentially into the adjacent enamel.
      const [, beam, center, thick] = stationAt(upper ? visor : spoon, z);
      const x = Math.cos(t),
        y = Math.sin(t);
      const fall = (upper ? 2.53 : 0.44) * Math.min(1, beam / 12) * x * x;
      return [x * beam, side * (center - fall + thick * y * (y > 0 ? 1 : 0.22)), z];
    };
    const rows = upper ? visor : spoon;
    const knots = rows.flatMap(([z], i) => {
      const next = rows[i + 1];
      const count = next ? n(3, 2, 1) : 1;
      return Array.from({ length: count }, (_, j) => z + (((next?.[0] ?? z) - z) * j) / count);
    });
    stock.add(name, "paint", loft(knots, n(52, 30, 16), rim, !upper));
    // A fine return at the edge carries short grouped apertures. These sit
    // in a different plane from the main side galleries and work on the
    // actual taper, including the heavily foreshortened rear quarter.
    if (lod !== 2) {
      for (const sign of [-1, 1]) {
        for (let j = 0; j < (upper ? 36 : 19); j++) {
          if (j % 11 === 5 || j % 7 === 1) continue;
          const z = (upper ? -49.1 : -48.35) + 0.249 * j;
          const edge = (s: number, h: number) => {
            const [x, y, p] = rim(s, sign < 0 ? pi - h : h);
            return [x + 0.023 * sign, y, p] as Vec3;
          };
          stock.add(
            name + "-ports",
            "window",
            quad(
              edge(z, 0.09),
              edge(z, 0.154),
              edge(z + 0.13, 0.154),
              edge(z + 0.13, 0.09),
              side * sign < 0,
            ),
          );
        }
      }
    }
  }
  // A short visible inner cap disappears under an eyepiece-like aft mantle.
  // The annular return at the cut-off edge is genuine inner geometry and
  // leaves a reveal above the smaller raised stem. Widths taper independently.
  stock.add(
    "crown-insert",
    "plate",
    loft(n(15, 8, 6), n(24, 14, 8), (u, t) => {
      const v = Math.sqrt(Math.sin(pi * (u * 0.99 + 0.005)));
      return [Math.cos(t) * 2.69 * v, 6.41 + 1.61 * u + Math.sin(t) * 2.19 * v, -47.85 + 15.5 * u];
    }),
  );
  const visorArc = (t: number, angle: number, scale: number): Vec3 => {
    const z = -42.46 + t * 26.7;
    const [, r, c, h] = stationAt(mantle, z);
    return [r * Math.cos(angle) * scale, c + h * Math.sin(angle) * scale, z];
  };
  const count = n(38, 21, 12);
  stock.add(
    "crown-mantle",
    "paint",
    loft(n(20, 12, 7), count, (t, a) => visorArc(t, a, 1)),
  );
  stock.add(
    "crown-reveal",
    "inset",
    loft(
      2,
      count,
      (u, a) => {
        const [x, y, z] = visorArc(0, a, 0.84 + 0.16 * u);
        return [x, y, z - 0.04];
      },
      false,
      false,
    ),
  );
  stock.add(
    "crown-reveal",
    "inset",
    loft(
      2,
      count,
      (u, a) => {
        const [x, y, z] = visorArc(u * 0.025, a, 0.843);
        return [x, y, z - 0.04];
      },
      true,
      false,
    ),
  );
  // The curved cheek hides the outer sides of the rear bank. Its top and
  // bottom margins lie inside the adjacent shells even at sparse distance.
  for (const sign of [-1, 1]) {
    stock.add(
      sign < 0 ? "port-scallop" : "starboard-scallop",
      "paint",
      loft(
        n(16, 9, 6),
        n(26, 14, 8),
        (u, a) => {
          const z = -43.21 + 10.32 * u;
          const v = Math.sqrt(Math.sin(pi * (u * 0.99 + 0.005)));
          // Never curl through the light disc centred at X=8.76. Even at
          // full aperture the web must stay outside 8.76+1.51=10.27.
          const x = 11.21 + 0.67 * u + v * (0.74 * Math.cos(a) - 0.17 * Math.sin(a) ** 2);
          return [sign * x, -0.39 + v * Math.sin(a) * 3.84, z];
        },
        sign < 0,
      ),
    );
  }
  // The shadowed end of the chamber is geometry, with no baked shadow.
  stock.add(
    "stern-gasket",
    "inset",
    loft(3, n(49, 26, 12), (t, a) => [
      12.04 * Math.cos(a) * (1 + 0.05 * t),
      5.21 * Math.sin(a),
      -40.8 + 2 * t,
    ]),
  );
  const engines = [
    [-3.31, -1.43, 3, -47.8],
    [3.31, -1.43, 3, -47.8],
    [0, 2.45, 1.98, -47.93],
    [-5.62, 2.37, 1.38, -45.75],
    [5.62, 2.37, 1.38, -45.75],
    [-7.79, -2.82, 1.22, -45.36],
    [7.79, -2.82, 1.22, -45.36],
    [-8.76, 0.87, 1.51, -44.91],
    [8.76, 0.87, 1.51, -44.91],
  ] as const;
  for (const [id, [x, y, r, tail]] of engines.entries()) {
    const z = tail + 2.34 * (1 - reach);
    const owner = "drive-" + String(id);
    const sides = n(id < 3 ? 28 : 18, 14, 8);
    /** Independent radius-depth loops model an actual lip and inset disc.
     * @param finish - Finish around the mouth. @param path - [radius,depth]
     * knots. Increasing radius creates a ring facing aft. */
    const lathe = (finish: Finish, path: readonly (readonly [number, number])[]) => {
      stock.add(
        owner,
        finish,
        loft(
          path.length - 1,
          sides,
          (t, a) => {
            const [radius, q] = checked(path, Math.round(t * (path.length - 1)));
            return [x + r * radius * Math.cos(a), y + r * radius * Math.sin(a), z + q * r];
          },
          false,
          false,
        ),
      );
    };
    lathe("inset", [
      [0.64, 0.27],
      [0.77, 0.044],
      [0.87, 0.03],
      [0.96, 0.13],
      [0.99, 0.36],
      [0.84, (-38 - z) / r],
    ]);
    lathe("rim-metal", [
      [0.722, 0.038],
      [0.727, 0],
      [0.83, -0.015],
      [0.885, 0.03],
    ]);
    if (lod !== 2) {
      lathe("rim-metal", [
        [0.969, 0.23],
        [0.988, 0.23],
        [0.991, 0.291],
        [0.976, 0.293],
      ]);
      // Stepped porcelain sleeves and thin ribs behind the return stop
      // the dark annulus from reading as a bare canister in profile.
      const sleeve = (-39.1 - z) / r;
      lathe("ceramic", [
        [0.98, 0.38],
        [1.005, 0.43],
        [0.92, 0.82],
        [0.91, sleeve],
      ]);
      for (const a of [0.45, 0.51, 0.76, 0.84]) {
        const ro = 1.012 - (a - 0.45) * 0.21;
        lathe("rim-metal", [
          [ro - 0.05, a],
          [ro, a + 0.008],
          [ro, a + 0.036],
          [ro - 0.05, a + 0.04],
        ]);
      }
      if (!lod)
        for (let j = 0; j < sides; j += 2) {
          const at = (k: number, w: number, q: number): Vec3 => {
            const a = (pi * 2 * k) / sides;
            return [x + w * r * Math.cos(a), y + w * r * Math.sin(a), z + q * r];
          };
          stock.add(
            owner + "-rib",
            "rim-metal",
            quad(
              at(j, 0.889, 0.027),
              at(j, 1, 0.2),
              at(j + 0.96, 1, 0.2),
              at(j + 0.96, 0.889, 0.027),
              true,
            ),
          );
        }
      stock.add(
        owner + "-iris",
        "core",
        loft(1, sides, (t, a) => [
          x + 0.289 * r * Math.cos(a),
          y + 0.289 * r * Math.sin(a),
          z + (0.201 + t * 0.14) * r,
        ]),
      );
      for (const ray of [0, 1, 2]) {
        const rr = 0.32 + ray * 0.143;
        lathe("core", [
          [rr, 0.205],
          [rr + 0.029, 0.203],
        ]);
      }
    }
    stock.add(
      owner,
      "engine-glow",
      loft(1, sides, (t, a) => [
        x + 0.668 * r * Math.cos(a),
        y + 0.668 * r * Math.sin(a),
        z + (0.218 + t * 0.17) * r,
      ]),
    );
  }
}
