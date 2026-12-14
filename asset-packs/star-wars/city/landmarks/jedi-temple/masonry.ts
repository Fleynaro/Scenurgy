import type { Vec3 } from "@scenurgy/contracts";
import { sides, type Piece } from "../../../levels/jedi-temple/halls/kit/stock";
import type { Coat } from "../../../levels/jedi-temple/halls/identity";
import { pavement, threshold, type Design } from "./controls";

/**
 * @param p - Local frame. @param coat - Surface stock.
 * @param a - Lower half-width, half-depth, Y. @param b - Upper profile in same coordinates.
 * @param solid - Include in collision. @param cap - Cover the top when exposed.
 * Counterclockwise viewed from above, so +Z × +Y points west on the first side.
 */
export function batter(p: Piece, coat: Coat, a: Vec3, b: Vec3, solid = false, cap = true) {
  const section = ([x, z, y]: Vec3): [Vec3, Vec3, Vec3, Vec3] => [
    [-x, y, -z],
    [-x, y, z],
    [x, y, z],
    [x, y, -z],
  ];
  const bottom = section(a),
    top = section(b),
    layer = solid ? "solid" : "skin";
  for (const i of [0, 1, 2, 3] as const) {
    const j = ([1, 2, 3, 0] as const)[i];
    p.face(coat, bottom[i], bottom[j], top[j], top[i], layer);
  }
  if (cap) p.face(coat, ...top, layer);
}

/** @param wall - Local +Z points out. @param p - Recipe.
 * @param span - Tangent extent. @param run - Normal extent.
 * @param front - Reserve the centre for the opening on only one facade.
 * The projecting ribs and stepped shoulders, unlike the thin paired reveals,
 * are vertical. Keep their roots inside the terrace for all aspect ratios. */
function facade(wall: Piece, p: Design, span: number, run: number, front: boolean) {
  const base = p.dado * p.height,
    h = p.height,
    roof = (span * p.taper) / 2,
    end = (run * p.taper) / 2;
  const lower = 0.411 * run,
    stop = 0.45 * run;
  for (const s of sides) {
    const half = wall.child(s > 0 ? "r" : "l", "wall");
    const blade = half.child("blade", "pier", [s * span * 0.048, 0, 0]);
    blade.box("wall", -span * 0.032, span * 0.032, pavement, h + 1, end - 2, stop - 1, "solid");
    const shoulder = half.child("shoulder", "pier", [s * span * 0.114, 0, 0]);
    shoulder.box(
      "wall",
      -span * 0.033,
      span * 0.033,
      pavement,
      h - 2,
      end - 2,
      run * 0.392,
      "solid",
    );
    const length = run * 0.392 - end;
    const cap = shoulder.child("cap", "roof", [0, h - 2, end + length / 2]);
    batter(cap, "inset", [span * 0.027, length * 0.41, 0], [span * 0.015, length * 0.33, 8]);
    if (p.lod !== 2) {
      const rail = blade.child("ridge", "ledge");
      rail.box("trim", -span * 0.005, span * 0.005, h + 1, h + 2, end, stop - 4);
      for (let i = 0; i < 7; i++)
        rail
          .child("pin" + String(i), "spindle", [0, h + 2, end + ((stop - end - 5) * (i + 0.5)) / 7])
          .turn(
            "bronze",
            [
              [0, 1.2],
              [5, 0.65],
              [5, 0],
            ],
            wall.steps(8, 5, 4),
          );
    }
    // Compute spacing along the narrower roof edge so increasing the count
    // cannot push reveals off the wall, even at the steepest taper.
    const start = span * 0.148,
      pitch = (roof - start) / p.flutes,
      width = Math.min(span * 0.014, pitch * 0.32);
    for (let i = 0; i < p.flutes; i++) {
      const flute = half.child("reveal" + String(i), "flute", [
        s * (start + pitch * (i + 0.5)),
        0,
        0,
      ]);
      const top = h - 17,
        y0 = base + 1,
        z0 = lower - (lower - end) / (top - base);
      // Thin pilaster follows the linear batter. Return both outer edges
      // into the masonry rather than floating a strip over the surface.
      const strip = (q: Piece, c: Coat, m: number, r: number, d: number) => {
        q.face(
          c,
          [m - r, y0, z0 + d],
          [m + r, y0, z0 + d],
          [m + r, top, end + d],
          [m - r, top, end + d],
        );
        if (p.lod !== 2) {
          const l = m - r,
            u = m + r;
          q.face(c, [u, y0, z0], [u, top, end], [u, top, end + d], [u, y0, z0 + d]);
          q.face(c, [l, y0, z0], [l, y0, z0 + d], [l, top, end + d], [l, top, end]);
        }
      };
      strip(flute, "shade", 0, width, 0.24);
      if (p.lod !== 2)
        for (const side of sides)
          strip(
            flute.child(side > 0 ? "r" : "l", "rib"),
            "bronze",
            side * width * 0.71,
            width * 0.17,
            1.1,
          );
      if (!p.lod) strip(flute.child("spine", "rib"), "inset", 0, width * 0.23, 0.98);
    }
    // Foundation rhythm remains independent of full-height flutes.
    const bayStep = (span * 0.338) / p.bays;
    for (let i = 0; i < p.bays; i++) {
      const bay = half.child("bay" + String(i), "arch", [
        s * (span * 0.088 + (i + 0.5) * bayStep),
        pavement,
        run * 0.436,
      ]);
      const w = bayStep * 0.106,
        y = base * 0.76;
      bay.rect("inset", -w, w, 0, y, 0.13);
      if (p.lod === 2) continue;
      bay.child("lamp", "lamp").rect("light", -w * 0.54, w * 0.54, y * 0.76, y * 0.9, 0.18);
      for (const side of sides) {
        const pier = bay.child(side > 0 ? "r" : "l", "pier", [side * 1.6 * w, 0, 0]);
        batter(pier, "wall", [w * 0.62, 3, 0], [w * 0.52, 1.5, y + 0.2]);
      }
      bay.child("architrave", "lintel").box("trim", -2.2 * w, 2.2 * w, y, y + 1, -0.3, 1.65);
      if (!p.lod)
        bay.child("curb", "pavement").tile("inset", -bayStep * 0.4, bayStep * 0.4, 3, 11, 0.04);
    }
  }
  // Never run the central strip through the human vestibule.
  const y0 = front ? threshold(p).floor + 18 : pavement;
  wall
    .child("slot", "panel")
    .box("shade", -span * 0.016, span * 0.016, y0, h + 1, end - 1, stop - 3, "solid");
  wall.child("spine", "rib").box("inset", -span * 0.004, span * 0.004, y0, h + 2, end, stop - 2.6);
}

/** @param shell - Centre of the entire site. @param p - Validated metre plan.
 * Thin perimeter walls around a U-shaped opening leave a real volume at the
 * inner threshold, without generating or changing the indoor assembly. */
export function ziggurat(shell: Piece, p: Design) {
  const w = p.width,
    d = p.depth,
    base = p.height * p.dado,
    x = (w * p.taper) / 2,
    z = (d * p.taper) / 2;
  shell.child("plaza", "pavement").box("floor", -w / 2, w / 2, 0, pavement, -d / 2, d / 2, "solid");
  const plinth = shell.child("foundation", "plinth");
  const front = -d * 0.436;
  for (const s of sides) {
    const edge = plinth.child(s < 0 ? "l" : "r", "wall", [(s * (w * 0.436 + 1.6)) / 2, 0, 0]);
    edge.box(
      "wall",
      -(w * 0.436 - 1.6) / 2,
      (w * 0.436 - 1.6) / 2,
      pavement,
      base - 1,
      front,
      front + 2,
      "solid",
    );
    plinth
      .child(s < 0 ? "west" : "east", "wall", [s * (w * 0.436 - 1), 0, 0])
      .box("wall", -1, 1, pavement, base - 1, front + 2, -front - 2, "solid");
  }
  const lintel = threshold(p).floor + p.portalHeight;
  plinth
    .child("middle", "lintel")
    .box("wall", -1.6, 1.6, lintel, base - 1, front, front + 2, "solid");
  plinth
    .child("rear", "wall")
    .box("wall", -w * 0.436, w * 0.436, pavement, base - 1, -front - 2, -front, "solid");
  plinth
    .child("ceiling", "roof")
    .box("wall", -w * 0.436, w * 0.436, base - 1, base, front, -front, "solid");
  batter(
    shell.child("slope", "wall"),
    "wall",
    [w * 0.411, d * 0.411, base],
    [x, z, p.height - 17],
    true,
    false,
  );
  const cornice = shell.child("crown", "ledge");
  cornice.box("stone", -x - 4, x + 4, p.height - 17, p.height, -z - 4, z + 4, "solid");
  if (shell.w.lod !== 2) {
    cornice
      .child("fascia", "joint")
      .box("bronze", -x - 4.5, x + 4.5, p.height - 16, p.height - 14, -z - 4.5, z + 4.5);
    cornice
      .child("lip", "ledge")
      .box("trim", -x - 5, x + 5, p.height - 3, p.height - 1, -z - 5, z + 5);
  }
  for (const [i, name] of (["entry", "east", "rear", "west"] as const).entries()) {
    const face = shell.child(name, "wall", [0, 0, 0], Math.PI - (i * Math.PI) / 2);
    facade(face, p, i % 2 ? d : w, i % 2 ? w : d, i === 0);
  }
  for (let j = 0; j < p.tiers; j++) {
    // The last tier leaves room for all four independent bases, even for
    // the narrowest permitted plan and largest permissible tower radius.
    const scale = 0.98 - (0.1 * j) / (p.tiers - 1),
      a = x * scale,
      b = z * scale,
      y = p.height + j * 5.5;
    const terrace = shell.child("course" + String(j), "roof");
    batter(terrace, "stone", [a, b, y], [a - 2, b - 2, y + 4.8], true, false);
    terrace
      .child("band", "ledge")
      .box(j === p.tiers - 1 ? "floor" : "inset", -a, a, y + 4.8, y + 5.5, -b, b, "solid");
  }

  // The upper gallery is a set of independent stone bridges, open-sided
  // clerestories and copper roof lanterns. Width is limited by the clear
  // space between the nearest two spire bases, not a fixed square template.
  const gallery = shell.child("upper", "gallery", [0, p.height + p.tiers * 5.5, 0]);
  for (const [i, name] of (["front", "east", "rear", "west"] as const).entries()) {
    const azimuth = (i * Math.PI) / 2;
    const wing = gallery.child(name, "gallery", [0, 0, 0], azimuth);
    const a = i % 2 ? z : x,
      b = i % 2 ? x : z;
    const half = Math.min(a * 0.23, a * p.setback - 1.3 * p.radius * p.slenderness - 1);
    const start = Math.max(p.radius * 1.3, b * 0.19),
      end = b * 0.743;
    const pylon = wing.child("atrium", "structure", [0, 0, -(start + end) / 2]);
    const run = (end - start) * 0.5;
    pylon.box("stone", -half, half, 0, 3.5, -run, run, "solid");
    pylon
      .child("lightwell", "panel")
      .box("inset", -half * 0.83, half * 0.83, 3.5, 10, -run * 0.91, run * 0.91, "solid");
    pylon.child("cap", "ledge").box("trim", -half * 0.95, half * 0.95, 10, 11, -run, run, "solid");
    batter(
      pylon.child("lantern", "roof"),
      "inset",
      [half * 0.66, run * 0.92, 11],
      [half * 0.41, run * 0.76, 18],
      true,
    );
    if (p.lod === 2) continue;
    for (const s of sides) {
      const border = wing.child(s < 0 ? "left" : "right", "ledge", [s * a * 0.818, 0, 0]);
      border.box("trim", -2, 2, 0, 1.4, -b * 0.81, b * 0.81);
      const seams = wing.child(s < 0 ? "leftSteps" : "rightSteps", "inlay");
      const offset = s * half * 1.16;
      seams.tile("bronze", offset - 0.8, offset + 0.8, -end, -start, 0.12);
      for (let j = 0; j < 5; j++) {
        const pier = pylon.child((s < 0 ? "l" : "r") + String(j), "pier", [
          s * half * 0.835,
          3.5,
          run * (j - 2) * 0.42,
        ]);
        pier.box("wall", -1.5, 1.5, 0, 6.5, -1.3, 1.3);
      }
    }
    if (!p.lod)
      for (let j = -3; j <= 3; j++) {
        const stub = wing.child("post" + String(j), "plinth", [a * j * 0.246, 0, -b * 0.847]);
        batter(stub, "stone", [1.8, 1.8, 0], [1.2, 1.2, 3]);
      }
  }
}
