import type { Level, Mesh, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy, fade, mul, rgb, sides } from "../anatomy/shape";
import type { Horse } from "../horses";
import type { Fit } from "./controls";

// Radius in mm from the 1.17 m rib centre of the unwarped CC0 body.
// Columns are angles 0, 0.4, 0.8, 1.2 and 1.6 radians down from the
// spine; rows are transverse cuts every 10 cm from Z=-0.45 to +0.05.
// This is a saddle tree, not another skin: it bridges small muscle folds
// and is constant across LODs. The full conformation warp is applied last.
const cuts = [
  [343, 353, 347, 305, 279],
  [332, 333, 320, 320, 319],
  [324, 324, 322, 325, 336],
  [321, 321, 320, 322, 337],
  [323, 322, 316, 313, 326],
  [355, 342, 318, 301, 303],
] as const;

/** @param angle - Signed arc from the spine toward either flank.
 * @param z - Position along the back in rest metres. @param lift - Layer
 * normal offset in metres. @returns Rest-space point before fitting. */
function point(angle: number, z: number, lift: number): V {
  const v = Math.abs(angle) / 0.4,
    u = (z + 0.45) * 10;
  const i = Math.min(4, Math.floor(u)),
    j = Math.min(3, Math.floor(v));
  const section = (row: (typeof cuts)[number]) =>
    (row[j] ?? 0) * (j + 1 - v) + (row[j + 1] ?? 0) * (v - j);
  const r =
    lift +
    0.001 * ((i + 1 - u) * section(cuts[i] ?? cuts[0]) + (u - i) * section(cuts[i + 1] ?? cuts[5]));
  return [r * Math.sin(angle), 1.17 + r * Math.cos(angle), z];
}

type Sheet = (along: number, across: number, outer: number) => V;
/** @param mesh - Shared material stream. @param dye - Linear base colour.
 * @param at - Fitted outline and thickness map. @param n - Fore-aft
 * subdivisions. @param m - Transverse subdivisions. The two faces share
 * their perimeter indices with the rolled edges. Along × across points
 * outwards (Z × X at the withers); reverse winding on opposite faces. */
function panel(mesh: Mesh, dye: V, at: Sheet, n: number, m: number) {
  const vertex = (u: number, v: number, w: number) => {
    const edge = Math.min(u, 1 - u, v, 1 - v);
    return mesh.weld(at(u, v, w), "root", {}, edge === 0 ? mul(dye, 0.69) : dye);
  };
  for (const k of [0, 1]) {
    mesh.grid(n, m, (u, v) => vertex(u, v, k), false, k === 0);
    mesh.grid(1, m, (w, v) => vertex(k, v, w), false, k === 1);
    mesh.grid(n, 1, (u, w) => vertex(u, k, w), false, k === 1);
  }
}

/** @param d - Sealed inventory. @param p - Independent Horse equipment.
 * @param fit - Same metric fit as the body. Only the installed layers
 * draw. Draping over one chart avoids pushing the entire saddle upwards
 * just to clear a blanket at one corner of a flap. */
export function ridingGear(d: Anatomy, p: Horse, fit: Fit) {
  if (!p.blanket && !p.saddle) return;
  const s = p.height / 1.5,
    leather = rgb(p.leather);
  const at = (angle: number, z: number, lift: number) => fit(point(angle, z, lift));
  const rows = (lod: Level) => ([12, 8, 6] as const)[lod];
  if (p.blanket) {
    const pad: Sheet = (u, v, w) => {
      const x = 2 * v - 1;
      // Round off the corners over the last 5 cm of the pad. Bias the
      // centre rearward to clear the steep rise of the withers.
      const z = -0.201 + (2 * u - 1) * (0.242 - 0.035 * x ** 8);
      return at(x * 1.37, z, -0.004 + w * 0.024);
    };
    d.part("cloth", "coat", "barrel", pad(0.5, 0.5, 1), "cloth", 2, (m, lod) => {
      panel(m, rgb(p.cloth), pad, rows(lod), 2 * rows(lod));
    });
  }
  if (!p.saddle) return;
  // A 20 mm compressed pad changes the underside, never the rider anchor.
  // Both leather parts bridge the same thin felt lining. Their common
  // root influence keeps the fitted offsets unchanged throughout a gait.
  const base = p.blanket ? 0.025 : 0.002;
  const upper: Sheet = (u, v, w) => {
    const x = 2 * v - 1,
      z = -0.19 + (2 * u - 1) * (0.21 - 0.042 * x ** 4);
    const rear = fade((0.32 - u) / 0.29),
      front = fade((u - 0.68) / 0.31);
    const lip = (0.042 + 0.076 * p.seat) * rear + 0.051 * front;
    const top = 0.045 + (0.047 + lip) * (1 - x * x);
    return at(x * (0.68 + 0.075 * rear - 0.08 * Math.sin(Math.PI * u)), z, base + w * (top - base));
  };
  const seat = fit([0, 1.487, -0.185]);
  d.mounts.set("saddle", [0, seat[1] + 0.064 * p.height, seat[2]]);
  d.part("saddle", "saddle", "barrel", upper(0.5, 0.5, 1), "leather", 2, (m, lod) => {
    panel(m, leather, upper, rows(lod), rows(lod));
  });
  for (const [sign, side] of sides) {
    const flap: Sheet = (u, v, w) => {
      const f = sign === 1 ? v : 1 - v;
      const z = -0.155 + 0.017 * f + (2 * u - 1) * (0.147 - 0.038 * (2 * f - 1) ** 4 - 0.023 * f);
      // The flap begins underneath the seat, then curves down over
      // the cloth to the girth. Allow another 4 mm for chord error.
      const top = 0.049 + 0.016 * Math.sin(Math.PI * f) * Math.sin(Math.PI * u);
      return at(sign * (0.49 + f * 0.976), z, base + 0.004 + w * (top - base - 0.004));
    };
    d.part(side + "Flap", "saddle", "saddle", flap(0.5, 0.5, 1), "leather", 2, (m, lod) => {
      panel(m, leather, flap, rows(lod), rows(lod));
    });
    // Start the leather inside the lower flap; hang the bottom straight
    // down from its widest rib so the stirrup does not enter the belly.
    const top = at(sign * 1.33, -0.155, 0.042);
    const hang = at(sign * 1.55, -0.155, 0.037);
    const end: V = [hang[0], seat[1] - 0.338 * p.height, hang[2]];
    d.loft(
      side + "Strap",
      "harness",
      "saddle",
      "leather",
      leather,
      [
        [top, 0, 0, "root"],
        [at(sign * 1.42, -0.155, 0.044), 0.009 * s, 0.023 * s, "root"],
        [hang, 0.009 * s, 0.023 * s, "root"],
        [[end[0], end[1] + 0.021 * s, end[2]], 0.009 * s, 0.023 * s, "root"],
        [end, 0, 0, "root"],
      ],
      { axis: [0, -1, 0], sides: [8, 6, 4], steps: [2, 1, 1] },
    );
    d.oval(
      side + "Stirrup",
      "stirrup",
      "saddle",
      "fitting",
      rgb(0xca9842),
      end,
      [0.018 * p.height, 0.021 * p.height, 0.041 * p.height],
      "root",
      { last: 1 },
    );
  }
}
