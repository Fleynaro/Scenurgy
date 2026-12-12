import type { Bus, Paint, Pen } from "../mesh";
import type { End } from "./profile";
import { detail, mix, pad, strip } from "./profile";

/** @param b - Front inventory. @param a - Transverse sheet coordinate system.
 * @param foot - Top of bumper. @param rise - Visible panel above the bumper.
 * @returns Nothing. Continue the glass outline with an opaque scuttle. The
 * uninterrupted apron on a sealed front permits a deeper centre dip. The
 * sill and optical aperture stay at their original elevations. */
export function scuttle(b: Bus, a: End, foot: number, rise: number) {
  const { p } = b;
  const closed = p.grille === "sealed";
  const swept = p.lights === "blade" || p.lights === "matrix";
  const deep = closed && swept;
  const id = a.id + ".scuttle";
  const depth = deep ? 0.21 + 0.0021 * p.screenRake : 0.079;
  const lip = Math.min(0.022, 0.035 * rise);
  // A shallow fourth power flattens the centre of the valance. The two
  // shoulders climb to join the screen posts without masking either pane.
  const edge = (u: number) => a.sill - rise * depth * (1 - 0.42 * u ** 4);
  const end = Math.min(1, a.outer + 0.024);
  const finish: Paint = swept ? "display" : "body";
  b.add(id, "EndPanel", a.at(0, edge(0)), [finish, "chrome"], (m) => {
    const n = detail(m, 24, 12, 6);
    strip(m, finish, a, -end, end, n, edge, a.sill, 0.012);
    strip(m, "chrome", a, -end, end, n, (u) => edge(u) - lip, edge, 0.013);
  });
  if (!deep) return;

  // The service door is a tapered pressing. A narrow dark shut line, four
  // inclined returns and the broad painted centre share the same curved
  // section. Nest the three contours to expose only the outermost rim.
  const height = (u: number, upper: boolean) =>
    upper ? edge(u) - lip - 0.031 * rise : foot + rise * (0.072 + 0.095 * u * u);
  const width = p.lights === "blade" ? 0.42 : 0.525;
  const panel = id + ".cover";
  b.add(
    panel,
    "EndPanel",
    a.at(0, foot + 0.33 * rise),
    ["body", "gunmetal"],
    (m) => {
      const n = detail(m, 14, 8, 4);
      const contour = (t: number, upper: boolean, inset: number, lift: number) => {
        const half = width * (upper ? 1.08 : 0.9);
        const u = t * (half - inset / a.core);
        return a.at(u, height(u, upper) + (upper ? -1 : 1) * inset, lift);
      };
      for (let i = 0; i < n; i++) {
        const l = (2 * i) / n - 1,
          r = (2 * (i + 1)) / n - 1;
        const corners = (inset: number, lift: number) =>
          [
            contour(l, false, inset, lift),
            contour(r, false, inset, lift),
            contour(r, true, inset, lift),
            contour(l, true, inset, lift),
          ] as const;
        const size = Math.min(0.036, 0.06 * rise);
        const seam = corners(0, 0.005);
        const rim = corners(size * 0.22, 0.011);
        const face = corners(size, 0.035);
        m.face("body", a.out, ...face);
        for (const [j, k] of [
          [0, 1],
          [2, 3],
          [1, 2],
          [3, 0],
        ] as const) {
          if ((j === 1 && i < n - 1) || (j === 3 && i > 0)) continue;
          m.face("gunmetal", a.out, seam[j], seam[k], rim[k], rim[j]);
          m.face("body", a.out, rim[j], rim[k], face[k], face[j]);
        }
      }
    },
    1,
  );
  // A rolled highlight follows the shoulder line from either side of the
  // centre medallion. The bright upper bevel tapers as it nears the lamps.
  const spine = (u: number) => foot + rise * (0.455 + 0.32 * u * u);
  const gauge = Math.min(0.037, 0.058 * rise);
  b.add(
    panel + ".bead",
    "BumperMoulding",
    a.at(0, spine(0), 0.049),
    ["chrome", "gunmetal"],
    (m) => {
      const n = detail(m, 16, 8, 4);
      strip(
        m,
        "chrome",
        a,
        -width,
        width,
        n,
        spine,
        (u) => spine(u) + gauge * (1 - 1.8 * Math.abs(u)),
        0.048,
      );
      strip(m, "gunmetal", a, -width, width, n, (u) => spine(u) - gauge * 0.27, spine, 0.048);
    },
    1,
  );
}

/** @param b - Front inventory. @param a - Curved end chart.
 * @param s - Handedness. @param foot - Bumper crown. @param rise - Free height.
 * @returns Nothing. Each lamp is bounded by two swept lines. Map coordinates
 * along and across this channel into the body chart for the bezel, gasket,
 * return, daytime strip and amber repeater. Projectors use true round lenses
 * whose flared metal collars penetrate the local housing. */
export function sweptLamps(b: Bus, a: End, s: number, foot: number, rise: number) {
  const { p } = b;
  const blade = p.lights === "blade",
    sealed = p.grille === "sealed";
  const size = 0.72 + 0.0028 * p.lampSize;
  const start = sealed ? (blade ? 0.465 : 0.582) : 0.577;
  const length = (1.133 - start) * size;
  const x = (t: number) => s * (start + length * t);
  const h = Math.min(blade ? 0.225 : 0.348, rise * (blade ? 0.315 : 0.5)) * size;
  // The tip is finite even at the coarsest LOD. A concave leading edge
  // and upturned trailing edge produce a long blade or a taller lamp bank.
  const point = (t: number, v: number, z: number) => {
    const centre = foot + rise * ((sealed ? 0.338 : 0.425) + (blade ? 0.177 : 0.089) * t * t);
    const width = h * (0.24 + 0.76 * Math.sin(Math.PI * t) ** 0.55);
    return a.at(x(t), centre + (v - 0.5) * width, z);
  };
  const id = a.id + (s < 0 ? ".lampL" : ".lampR");
  const centre = point(0.5, 0.5, 0.045);
  /** @param m - Current representation. @param paint - Layer finish.
   * @param l - Inner station. @param r - Outer station. @param low - Lower
   * contour fraction. @param high - Upper fraction. @param z - Relief.
   * @returns Nothing. Reuse the full width sampling for adjacent layers. */
  function band(m: Pen, paint: Paint, l: number, r: number, low: number, high: number, z: number) {
    const n = detail(m, 14, 8, 5);
    for (let i = 0; i < n; i++) {
      const u = mix(l, r, i / n),
        v = mix(l, r, (i + 1) / n);
      m.face(
        paint,
        a.out,
        point(u, low, z),
        point(v, low, z),
        point(v, high, z),
        point(u, high, z),
      );
    }
  }
  b.add(id, "Headlamp", centre, ["chrome", "black", "display"], (m) => {
    const n = detail(m, 14, 8, 5);
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = (i + 1) / n;
      for (const y of [0, 1]) {
        m.face(
          "black",
          [0, y ? 1 : -1, 0],
          point(u, y, -0.009),
          point(v, y, -0.009),
          point(v, y, 0.038),
          point(u, y, 0.038),
        );
      }
    }
    for (const t of [0, 1])
      m.face(
        "black",
        [t ? s : -s, 0, 0],
        point(t, 0, -0.009),
        point(t, 1, -0.009),
        point(t, 1, 0.038),
        point(t, 0, 0.038),
      );
    band(m, "chrome", 0, 1, 0, 1, 0.038);
    band(m, "black", 0.023, 0.977, 0.052, 0.948, 0.044);
    band(m, "display", 0.059, 0.941, 0.117, 0.882, 0.05);
  });
  b.add(id + ".strip", "RunningLight", point(0.5, 0.81, 0.065), ["head"], (m) => {
    band(m, "head", 0.073, 0.913, 0.774, 0.864, 0.065);
    band(m, "head", 0.873, 0.913, 0.416, 0.774, 0.065);
  });
  b.add(
    id + ".indicator",
    "Indicator",
    point(0.84, 0.24, 0.065),
    ["amber"],
    (m) => {
      band(m, "amber", 0.757, 0.914, 0.17, 0.32, 0.065);
    },
    1,
  );
  const count = blade ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const t = blade ? 0.355 + i * 0.226 : 0.31 + i * 0.182;
    const at = point(t, 0.44, 0.074);
    const diameter =
      Math.min(0.49 * h, length * a.core * (blade ? 0.21 : 0.162)) * (i === 0 ? 1 : 0.925);
    b.add(id + ".lens" + String(i), "Projector", at, ["steel", "head"], (m) => {
      if (m.level < 2) pad(m, "steel", 1, at, diameter, diameter, 0.043, 1);
      pad(m, "head", 1, [at[0], at[1], at[2] + 0.007], diameter * 0.72, diameter * 0.72, 0.043, 1);
    });
  }
}
