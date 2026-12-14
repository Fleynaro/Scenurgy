import type { Vec3 } from "@scenurgy/contracts";
import type { HangarControls } from "../controls";
import { frame, type Masonry } from "../surface";

/** @param c - Berth spacing. @param tier - Zero-based from the floor.
 * @returns Cup centre in local metres. The top 12% is reserved for the
 * lintel. The 17 cm setback is the gap between the rear ashlar and the
 * terminal plane inside the black collar. It is independent of visual LOD. */
export function cupDatum(c: HangarControls, tier: number): Vec3 {
  return [c.recess - 0.17, ((tier + 0.5) * 0.88 * c.spring) / c.tiers, 0];
}
/** @param w - Material batcher. @param id - Independent occurrence.
 * @param origin - Centre of mouth at floor. @param yaw - Direction *into*
 * the alcove; for the two side walls this is 0 and π. All other poses and
 * panel normals are evaluated in this same local frame. */
export function dockingAlcove(w: Masonry, id: string, origin: Vec3, yaw: number) {
  const c = w.c,
    width = c.pitch - c.pier,
    h = width / 2;
  const p = (x: number, y: number, z = 0) => frame(origin, yaw, x, y, z);
  const wall = (z: number) => c.recess - c.curvature * (z / h) ** 2;
  // The portal is open over its entire span. The ends return to the bay's
  // pier line, rather than leaving a see-through wedge beside the cylinder.
  const yTop = c.spring * 0.89,
    run = c.recess - c.curvature;
  w.box(id + ".apron", "plate", p(c.recess / 2, -0.16), [c.recess, 0.32, width], yaw, true);
  w.box(
    id + ".lintel",
    "stone",
    p(0.45, (yTop + c.spring) / 2),
    [0.9, c.spring - yTop, c.pitch],
    yaw,
    true,
  );
  w.box(
    id + ".soffit",
    "shadow",
    p(c.recess / 2, c.spring + 0.19),
    [c.recess, 0.38, c.pitch],
    yaw,
    true,
  );
  for (const sign of [-1, 1]) {
    const key = id + (sign > 0 ? ".starboard" : ".port");
    w.box(
      key + ".return",
      "shadow",
      p(run / 2, c.spring / 2, sign * (h + c.pier / 4)),
      [run, c.spring, c.pier / 2],
      yaw,
      true,
    );
    // A broad pilaster and two narrow rebates make a deep reveal without
    // changing the nominal clear opening on the frame plane.
    if (w.lod !== 2)
      for (let j = 0; j < 3; j++) {
        const x = 0.81 + j * 0.42;
        w.box(
          key + ".reveal." + String(j),
          j === 1 ? "joint" : "stone",
          p(x, yTop / 2, sign * (h - 0.06)),
          [0.24, yTop, 0.12],
          yaw,
        );
      }
  }
  // Use an even count so the receiver at z=0 is on the curved wall, not
  // behind the flat chord of two oblique facets. Keep the physical wall
  // fixed at all LODs; simplify panel and edge work instead.
  for (let i = 0; i < 16; i++) {
    const a = h * (i / 8 - 1),
      b = h * ((i + 1) / 8 - 1);
    const left = (y: number, dx = 0) => p(wall(a) + dx, y, a),
      right = (y: number, dx = 0) => p(wall(b) + dx, y, b);
    w.face(id + ".back", "shadow", left(0), right(0), right(c.spring), left(c.spring), true);
    if (w.lod === 0) {
      const rows = Math.ceil(yTop / 1.2);
      for (let j = 1; j < rows; j++) {
        const y = (yTop * j) / rows;
        w.face(
          id + ".courses",
          "joint",
          left(y, -0.009),
          right(y, -0.009),
          right(y + 0.018, -0.009),
          left(y + 0.018, -0.009),
        );
      }
    }
  }
  const band = (0.88 * c.spring) / c.tiers,
    scale = Math.min(1, band / 4.4);
  for (let j = 0; j < c.tiers; j++) {
    const root = id + ".tier." + String(j),
      [x, y] = cupDatum(c, j);
    w.box(
      root + ".socket",
      "dark",
      p(x + 0.076, y + 0.42 * scale),
      [0.136, 1.95 * scale, 1.26],
      yaw,
    );
    // This is a hollow cup, not a rod hidden inside the fighter's tail.
    // Keep the full bore free over 35 cm and shade the lip separately.
    const n = ([16, 10, 6] as const)[w.lod],
      r = c.receiver;
    const ring = (i: number, radius: number, dx: number) =>
      p(
        x + dx,
        y + radius * Math.cos((i * 2 * Math.PI) / n),
        radius * Math.sin((i * 2 * Math.PI) / n),
      );
    for (let i = 0; i < n; i++) {
      const a = ring(i, r, -0.35),
        b = ring(i + 1, r, -0.35),
        d = ring(i + 1, r + 0.056, -0.35),
        e = ring(i, r + 0.056, -0.35);
      w.face(root + ".lip", "collar", a, b, d, e);
      w.face(root + ".bore", "void", a, ring(i, r, 0.01), ring(i + 1, r, 0.01), b);
      w.face(
        root + ".barrel",
        "dark",
        e,
        d,
        ring(i + 1, r + 0.056, 0.01),
        ring(i, r + 0.056, 0.01),
      );
    }
    for (let i = 1; i <= c.panels; i++)
      for (const sign of [-1, 1]) {
        const key = root + (sign > 0 ? ".r" : ".l") + String(i);
        // Local +Z follows the tangent (dx/dz,0,1), and the box's +X points
        // into the wall. atan(-dx/dz) aligns both axes without shearing LEDs.
        const z = sign * (0.84 + ((h - 1.32) * i) / c.panels);
        const angle = yaw + Math.atan((2 * c.curvature * z) / (h * h));
        const centre = p(wall(z) - 0.28, y + 0.39 * scale, z);
        const q = (dx: number, dy: number, dz = 0) => frame(centre, angle, dx, dy * scale, dz);
        const size = Math.min(0.73, (0.84 * (h - 1.32)) / c.panels);
        w.box(key + ".plate", "dark", centre, [0.22, 1.34 * scale, size], angle);
        for (const s of [-1, 1]) {
          const light = key + (s > 0 ? ".right" : ".left");
          w.box(
            light + ".meter",
            "pearl",
            q(-0.119, 0.18, s * size * 0.145),
            [0.023, 0.55 * scale, size * 0.063],
            angle,
          );
          if (w.lod !== 2)
            w.box(
              light + ".lead",
              "void",
              q(0, -1.19, s * size * 0.18),
              [0.09, 1.06 * scale, 0.082],
              angle,
            );
        }
        if (w.lod !== 2) {
          w.box(
            key + ".grille",
            "edge",
            q(-0.046, -1.73),
            [0.24, 0.22 * scale, size * 0.82],
            angle,
          );
          w.box(
            key + ".switches",
            "pearl",
            q(-0.119, -0.42),
            [0.023, 0.13 * scale, size * 0.39],
            angle,
          );
          if (w.lod === 0) {
            w.box(key + ".status", "red", q(-0.14, -0.42), [0.026, 0.13 * scale, 0.044], angle);
            for (let b = -2; b <= 2; b++)
              w.box(
                key + ".slots",
                "dark",
                q(-0.173, -1.73, size * b * 0.134),
                [0.018, 0.15 * scale, 0.038],
                angle,
              );
          }
        }
      }
  }
}
