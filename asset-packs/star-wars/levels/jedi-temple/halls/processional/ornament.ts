import type { Vec3 } from "@scenurgy/contracts";
import { sides, tau, type Piece } from "../kit/stock";

/** Paired woven roundels on a tiered banner. Curves are drawn in its
 * local XY plane. The spokes are generic geometric ornament, not copied
 * pixel art. A cross of pale braid separates upper and inverted lower devices. */
export function standard(p: Piece, width: number, length: number, points: number) {
  const x = width / 2;
  p.rect("banner", -x, x, -length, 0, 0);
  p.child("rod", "rail").box("gold", -x - 0.08, x + 0.08, -0.095, 0, -0.058, 0.058);
  // A two-sided cloth has independent front and back embroidery.
  // Neither face should look like an unmarked black rectangle when viewed
  // from the bridge instead of the lower court.
  embroidery(p, width, length, points);
  embroidery(p.child("lining", "banner", [0, 0, 0], Math.PI), width, length, points);
}

/** Keep all threads within the edge even for a particularly squat banner. */
function embroidery(p: Piece, width: number, length: number, points: number) {
  const x = width / 2,
    half = length / 2,
    total = Math.min(x, length * 0.225);
  const border = p.child("edge", "inlay");
  for (const s of sides) {
    border.rect("gold", s * x - 0.023, s * x + 0.023, -length, 0, 0.007);
    const cross = p.child("braid" + String(s), "inlay", [0, -half, 0]);
    cross.face(
      "thread",
      [-x, -s * total - 0.094, 0.012],
      [x, s * total - 0.094, 0.012],
      [x, s * total + 0.094, 0.012],
      [-x, -s * total + 0.094, 0.012],
    );
    const seal = p.child("seal" + String(s), "device", [0, -half + s * length * 0.264, 0.026]);
    const r = Math.min(x * 0.657, length * 0.135);
    const at = (a: number, k: number): Vec3 => [r * k * Math.cos(a), s * r * k * Math.sin(a), 0];
    const n = p.steps(38, 24, 14);
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = (tau * (i + 1)) / n;
      seal.face("gold", at(a, 0.94), at(a, 1), at(b, 1), at(b, 0.94));
      if (p.w.lod !== 2) seal.face("thread", at(a, 0.83), at(a, 0.85), at(b, 0.85), at(b, 0.83));
    }
    for (let i = 0; i < points; i++) {
      const angle = (tau * i) / points;
      seal.face("gold", at(angle - 0.19, 0.24), at(angle, 0.76), at(angle + 0.19, 0.24), [0, 0, 0]);
    }
    for (const f of sides) {
      // Two swept arcs narrow to a point towards the central braid.
      for (let i = 0; i < n; i++) {
        const tip = (j: number, outer: boolean): Vec3 => {
          const t = j / n;
          return [
            f * r * ((outer ? 1.28 : 1.05) * Math.sin(Math.PI * t * 0.76 + 0.62) + 0.19),
            s * r * (0.85 - 2.47 * t),
            0.004,
          ];
        };
        seal.face("thread", tip(i, false), tip(i, true), tip(i + 1, true), tip(i + 1, false));
      }
    }
  }
}

/** A small turned basin with blue-green luminous glass on an independent
 * stone pedestal. White core and cool rings are distinct optical owners;
 * no dynamic volumetric light is declared by the construction. */
export function votive(p: Piece, height: number, r: number) {
  p.box("stone", -r, r, 0, height, -r, r, "solid");
  p.child("shoe", "foot").box("gold", -r * 1.13, r * 1.13, 0, 0.16, -r * 1.13, r * 1.13, "solid");
  const top = p.child("urn", "bowl", [0, height, 0]);
  top.turn("bronze", [
    [0, 0],
    [0, r * 0.62],
    [r * 0.24, r * 0.39],
    [r * 0.33, r * 0.55],
    [r * 0.67, r * 0.96],
    [r * 0.83, r],
    [r * 0.93, r * 0.91],
    [r * 0.8, r * 0.74],
    [r * 0.75, 0],
  ]);
  top.turn(
    "bronze",
    [
      [0, 0],
      [0, r],
      [r * 0.92, r],
      [r * 0.92, 0],
    ],
    10,
    1,
    0,
    "proxy",
  );
  top.child("ring", "lamp").turn("cool", [
    [r * 0.72, r * 1.01],
    [r * 0.78, r * 1.01],
  ]);
  top.child("core", "beacon").turn("light", [
    [r * 0.77, r * 0.62],
    [r * 0.96, r * 0.41],
    [r * 1.21, r * 0.26],
    [r * 1.23, 0],
  ]);
  if (p.w.lod === 0)
    top.child("lens", "glazing").turn("glass", [
      [r * 0.84, r * 0.64],
      [r * 1.23, r * 0.52],
      [r * 1.54, r * 0.25],
      [r * 1.59, 0],
    ]);
}

/** One rectangular inlaid crossing tile with transverse joints and
 * elongated axial motifs. All branching is driven by detail or density;
 * the pattern does not own the structural floor under it. */
export function pavement(p: Piece, a: number, d: number, lanes: number) {
  const seam = p.child("seam", "joint");
  for (const s of sides) {
    const line = p.child("side" + String(s), "inlay", [s * 0.41 * a, 0, 0]);
    line.tile("inset", -0.16, 0.16, -d, d, 0.006);
    line.tile("trim", -0.07, 0.07, -d, d, 0.009);
    seam.tile("inset", -a, a, s * d - 0.025, s * d + 0.025, 0.008);
    const med = p.child("coin" + String(s), "medallion", [s * a * 0.41, 0, d]);
    const count = p.steps(24, 16, 10);
    med.turn(
      "bronze",
      [
        [0.011, 0.33],
        [0.019, 0.33],
        [0.019, 0],
      ],
      count,
    );
    med.turn(
      "trim",
      [
        [0.022, 0.288],
        [0.022, 0],
      ],
      count,
    );
  }
  if (p.w.lod === 2) return;
  // A narrower band remains at mid LOD, bolts only appear at inspection range.
  for (let i = 0; i < lanes; i++) {
    const x = (i / (lanes - 1) - 0.5) * a * 1.35;
    const strip = p.child("line" + String(i), "inlay", [x, 0, 0]);
    strip.tile("inset", -0.016, 0.016, -d * 0.73, d * 0.73, 0.013);
    if (!p.w.lod)
      for (const s of sides)
        strip.child("end" + String(s), "medallion", [0, 0, s * d * 0.73]).turn(
          "gold",
          [
            [0.015, 0.081],
            [0.015, 0],
          ],
          12,
        );
  }
}
