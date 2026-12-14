import type { Draft, V } from "../../houses/draft";
import { edges, type Point } from "../../apartments/massing";
import type { Well } from "../../apartments/interior/plan";
import type { Commercial } from "../parameters";
import { type Frame, rim } from "./frame";
import { cap, homothetic } from "./shell";

/** @param p - Independent lamp and aerial weights.
 * @param f - Fitted structure with a guaranteed inscribed radius.
 * @returns Radius to reserve at the shoulder of the profile, metres.
 * The widest collar takes at most 24% of the body radius. Even the narrowest
 * last tier (32%) has a visible margin. A 1.8 m ceiling keeps a hall lantern
 * in scale and holds its foot short of the atrium behind the 3.6 m lobby. */
export function bearing(p: Commercial, f: Frame) {
  if (p.lantern) return Math.min(0.24 * f.radius, 0.55 + 1.25 * p.lantern);
  return p.antenna ? Math.min(0.12 * f.radius, 0.34) : 0;
}

/** @param d - Requested representation.
 * @param p - Local tower controls.
 * @param parent - Physical roof owner.
 * @param f - Axes of the crown.
 * @param y - Height of the actual level platform in metres.
 * @param seat - Required support radius in metres.
 * The mounting platform may be an octagon at Far. Its inradius is at least
 * seat × cos(π/8), so the 82% lantern radius fits even between the vertices.
 * When both are selected, mount the mast on a second deck atop the lantern. */
export function summit(d: Draft, p: Commercial, parent: string, f: Frame, y: number, seat: number) {
  if (!seat) return;
  const point = f.point;
  let peak = y;
  if (p.lantern) {
    const id = parent + ".lantern";
    d.group(id, "Lantern", point(0, y, 0), parent);
    const radius = 0.82 * seat;
    // Eight glazed lights stand between a low metal sill and a small pitched
    // hood. All vertical dimensions follow the octagon on a narrow turret.
    const height = radius * (1.35 + 1.1 * p.lantern);
    const sill = y + 0.14 * height,
      shoulder = y + 0.77 * height;
    peak = y + height;
    const path = Array.from({ length: 8 }, (_, i): Point => {
      const angle = (Math.PI * i) / 4;
      const [x, , z] = point(radius * Math.sin(angle), y, radius * Math.cos(angle));
      return [x, z];
    });
    const top = homothetic(path, f.centre, 0.32);
    const gauge = Math.min(0.12, 0.16 * radius);
    for (const [j, [[x, z], [u, v]]] of edges(path).entries()) {
      const a = top[j],
        b = top[(j + 1) % top.length];
      if (!a || !b) throw Error("Broken roof lantern");
      const outward: V = [z - v, 0, u - x];
      d.face(
        id + ".sill",
        "LanternBase",
        "accent",
        outward,
        [
          [x, y, z],
          [u, y, v],
          [u, sill, v],
          [x, sill, z],
        ],
        { parent: id },
      );
      d.face(
        id + ".p" + String(j),
        "LanternPane",
        "glass",
        outward,
        [
          [x, sill, z],
          [u, sill, v],
          [u, shoulder, v],
          [x, shoulder, z],
        ],
        { parent: id },
      );
      d.face(
        id + ".hood",
        "LanternCap",
        "roof",
        outward,
        [
          [x, shoulder, z],
          [u, shoulder, v],
          [b[0], peak, b[1]],
          [a[0], peak, a[1]],
        ],
        { parent: id },
      );
      if (d.level < 2)
        d.box(
          id + ".post" + String(j),
          "LanternPost",
          "trim",
          [x, (shoulder + sill) / 2, z],
          [gauge, shoulder - sill, gauge],
          { parent: id },
        );
    }
    cap(d, id, top, peak);
    rim(d, id, "Coping", "accent", path, shoulder, gauge, 1.55 * gauge);
    if (!d.level && p.lighting > 0)
      rim(d, id, "CrownLight", "light", path, sill, gauge, 1.15 * gauge);
  }
  if (!p.antenna) return;
  const id = parent + ".mast",
    options = { parent: p.lantern ? parent + ".lantern" : parent };
  // A tapered radio aerial ends in a separate beacon. A narrower base fits
  // the small upper lantern disk. Its corners require width / sqrt(2).
  const width = Math.min(0.32, seat * (p.lantern ? 0.26 : 1.1));
  const height = 1 + p.antenna * (6 + Math.min(15, 0.04 * f.y));
  const finish = p.artDeco > 0.5 ? "accent" : "metal";
  d.box(
    id,
    "Aerial",
    finish,
    point(0, peak + 0.29 * height, 0),
    [width, 0.58 * height, width],
    options,
  );
  d.box(
    id + ".whip",
    "AerialTip",
    finish,
    point(0, peak + 0.79 * height, 0),
    [0.45 * width, 0.42 * height, 0.45 * width],
    { parent: id },
  );
  if (p.lighting > 0)
    d.box(
      id + ".beacon",
      "Beacon",
      "light",
      point(0, peak + height + width / 2, 0),
      [width, width, width],
      { parent: id },
    );
  if (!d.level)
    for (let i = 0; i < 3; i++)
      d.box(
        id + ".arm" + String(i),
        "AerialElement",
        finish,
        point(0, peak + height * (0.48 + 0.1 * i), 0),
        [Math.min(1.8, 0.38 * height) * (1 - i * 0.12), width * 0.27, width * 0.32],
        { parent: id, rotateY: f.yaw },
      );
}

/** @param d - Requested representation.
 * @param p - Tower controls.
 * @param parent - Structural roof.
 * @param f - Clearances at the base of the crown.
 * @param ring - Inner face of the supporting parapet.
 * @param wall - Centre line of the parapet.
 * @param h - Height of the opaque parapet, metres.
 * @param well - Optional void occupying part of the rear roof.
 * Lay a shallow walking surface and a glazed guard above the parapet. Keep
 * the inner edge outside the skylight and every frame, including the 90 mm
 * joint overrun. Excessively wide patios would otherwise cover part of a pane. */
export function terrace(
  d: Draft,
  p: Commercial,
  parent: string,
  f: Frame,
  ring: readonly Point[],
  wall: readonly Point[],
  h: number,
  well?: Well,
) {
  if (!p.rooftopTerrace) return;
  // The equipment and crown stay inside a smaller (97% minus terrace)
  // ring. Allow at least 120 mm around the court, measured on each normal.
  let inner = 1 - 0.2 * p.rooftopTerrace;
  if (well)
    for (const [[x, z], [u, v]] of edges(ring)) {
      const nx = z - v,
        nz = u - x;
      const support = nx * (nx > 0 ? well.x1 : well.x0) + nz * (nz > 0 ? well.z1 : well.z0);
      inner = Math.max(inner, (support + 0.12 * Math.hypot(nx, nz)) / (nx * x + nz * z));
    }
  // Keep the discrete raised trim even where the applied 12 mm paving would
  // project to less than 1 mm of width and risk coincident Float32 vertices.
  if (d.level < 2 && (1 - inner) * f.radius > 0.001) {
    const path = homothetic(ring, f.centre, inner);
    const y = f.y + 0.012;
    for (const [j, [[x, z], [u, v]]] of edges(ring).entries()) {
      const a = path[j],
        b = path[(j + 1) % path.length];
      if (!a || !b) throw Error("Missing roof terrace return");
      d.face(
        parent + ".deck",
        "TerraceDeck",
        "tile",
        [0, 1, 0],
        [
          [x, y, z],
          [u, y, v],
          [b[0], y, b[1]],
          [a[0], y, a[1]],
        ],
        { parent },
      );
    }
  }
  const height = Math.max(0.2, 1.07 + 0.28 * p.rooftopTerrace - h);
  rim(d, parent, "TerraceRail", "glass", wall, f.y + h + height / 2, height, 0.055, true);
  if (d.level < 2) rim(d, parent, "Handrail", "metal", wall, f.y + h + height, 0.07, 0.1);
}

/** @param d - Requested level.
 * @param p - Admitted plant and collector intensity.
 * @param parent - Existing roof.
 * @param f - Roof axes and the service strip allocated before fitting the central volume.
 * The two banks use disjoint halves of the strip when both are present. A
 * 10% lateral construction margin fits end trims. No assumption about the
 * world direction of sunlight or a live power system enters this geometry. */
export function equipment(d: Draft, p: Commercial, parent: string, f: Frame) {
  if (!f.service) return;
  const [w, b] = f.half,
    z = b - 0.5 * f.service;
  const { point, y, yaw } = f;
  const split = p.solar > 0 && p.plant > 0;
  const span = (split ? 0.9 : 1.8) * w;
  if (p.plant) {
    const count = 1 + Math.floor(2 * p.plant);
    // A service bank can be shorter than the available apron. Limit the
    // length of one rooftop unit to 3 m even on very large retail plates.
    const pitch = Math.min(span / count, 3),
      width = 0.88 * pitch,
      depth = f.service * 0.8;
    const height = 0.67 + 1.4 * p.plant;
    for (let i = 0; i < count; i++) {
      const id = parent + ".unit" + String(i);
      const x = (split ? -0.5 * w : 0) + pitch * (i + 0.5 - count / 2);
      const o = { parent: id, rotateY: yaw };
      d.box(id, "MechanicalPlant", "panel", point(x, y + height / 2, z), [width, height, depth], {
        parent,
        rotateY: yaw,
        solid: true,
      });
      // The recessed intake and its row of slats are separate optical
      // features. The fan boss is visible from overhead inspection cameras.
      if (d.level < 2) {
        d.box(
          id + ".intake",
          "IntakeGrille",
          "dark",
          point(x, y + 0.53 * height, z + 0.5 * depth),
          [0.8 * width, 0.65 * height, 0.045],
          o,
        );
        const diameter = 0.68 * Math.min(width, depth);
        d.box(
          id + ".fan",
          "Ventilator",
          "metal",
          point(x, y + height + 0.06, z),
          [diameter, 0.12, diameter],
          o,
        );
        if (!d.level)
          for (let j = 0; j < 5; j++)
            d.box(
              id + ".fin" + String(j),
              "RoofLouvre",
              "metal",
              point(x, y + height * (0.28 + 0.12 * j), z + 0.5 * depth + 0.03),
              [0.81 * width, 0.045, 0.06],
              o,
            );
      }
    }
  }
  if (!p.solar) return;
  const count = 1 + Math.round(7 * p.solar);
  const pitch = Math.min(span / count, 1.65);
  // Positive rotation about X lowers the forward (+Z) edge. Set the
  // centre above the slab by its vertical half projection plus 120 mm.
  // A vertical support at the midpoint reaches the lower face at
  // centreY - thickness/(2*cos(a)), by the equation of that tilted plane.
  const angle = 0.22 + 0.14 * p.eco,
    depth = f.service * 0.8,
    thickness = 0.07;
  const height = 0.12 + (Math.sin(angle) * depth + Math.cos(angle) * thickness) / 2;
  const rack = height - thickness / (2 * Math.cos(angle));
  for (let i = 0; i < count; i++) {
    const x = (split ? 0.5 * w : 0) + pitch * (i + 0.5 - count / 2);
    const id = parent + ".solar" + String(i);
    d.box(id, "SolarCollector", "dark", point(x, y + height, z), [0.93 * pitch, thickness, depth], {
      parent,
      rotateX: angle,
      rotateY: yaw,
    });
    d.box(
      id + ".rack",
      "CollectorRack",
      "metal",
      point(x, y + rack / 2, z),
      [0.6 * pitch, rack, Math.min(0.13, 0.3 * depth)],
      { parent: id, rotateY: yaw },
    );
    if (!d.level)
      d.box(
        id + ".bus",
        "CollectorBus",
        "trim",
        point(x, y + height + thickness / 2, z),
        [0.025, 0.02, depth],
        { parent: id, rotateX: angle, rotateY: yaw },
      );
  }
}
