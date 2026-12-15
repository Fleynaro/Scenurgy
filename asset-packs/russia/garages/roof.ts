import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Garage } from "./parameters";

/** @param d - Survey. @param parent - Bay ID. @param id - Panel ID.
 * @param role - Wall substance. @param points - Three corners in metres.
 * @param normal - Exterior axis. Two-sided gable infill keeps the interior
 * legible through open leaves without placing a solid block inside the bay. */
function infill(d: Draft, parent: string, id: string, role: Finish, points: V[], normal: V) {
  for (const s of [-1, 1])
    d.face(id, "GableWall", role, [s * normal[0], 0, s * normal[2]], points, { parent });
}

/** @param d - Working survey. @param p - Decoded controls.
 * @param x - Centre of this module. @param w - Physical bay width.
 * @param key - Local address. @param wall - Enclosure material.
 * @param detail - Near-device allowance. Ridge lines, flues and drip direction
 * are seed-stable; the expensive seam work is confined to close inspection. */
export function crown(
  d: Draft,
  p: Garage,
  x: number,
  w: number,
  key: string,
  wall: Finish,
  detail: number,
) {
  const h = p.height,
    a = w / 2,
    b = p.depth / 2,
    over = b + p.verge;
  const t = p.roof === "flat" ? 0 : p.rise * (1 - p.drift * d.random(key + ".rise"));
  const stock = { parent: key, solid: true };
  const side = { parent: key };
  const low = h + 0.016,
    high = low + t;
  if (p.roof === "gable") {
    for (const s of [-1, 1]) {
      const id = key + (s < 0 ? ".west" : ".east");
      const pitch = -s * Math.atan(t / a);
      d.box(
        id,
        "RoofPlane",
        "roof",
        [x + (s * a) / 2, (high + low) / 2, 0],
        [Math.hypot(a, t), 0.056, 2 * over],
        { ...stock, rotateZ: pitch },
      );
      for (const f of [-1, 1]) {
        if (d.level === 2) continue;
        d.beam(
          id + (f < 0 ? ".rear" : ".front"),
          "Bargeboard",
          "trim",
          [x + s * a, low, f * over],
          [x, high, f * over],
          0.097,
          0.036,
          side,
        );
      }
      const z = s * b;
      infill(
        d,
        key,
        key + (s < 0 ? ".rearGable" : ".frontGable"),
        wall,
        [
          [x - a, h, z],
          [x + a, h, z],
          [x, h + t, z],
        ],
        [0, 0, s],
      );
      if (d.level < 2)
        d.box(id + ".batten", "VerticalStud", "trim", [x, h + t * 0.48, z], [0.045, t, 0.05], side);
      if (detail >= 2) {
        const n = Math.floor((2 * over) / (detail === 3 ? 0.47 : 0.94));
        for (let j = 1; j < n; j++) {
          const at = ((2 * j) / n - 1) * over;
          d.beam(
            id + ".seam" + String(j),
            "RoofRib",
            "metal",
            [x + s * a, low + 0.039, at],
            [x, high + 0.039, at],
            0.028,
            0.02,
            side,
          );
        }
      }
    }
    d.box(
      key + ".ridge",
      "RoofRidge",
      "trim",
      [x, high + 0.035, 0],
      [0.093, 0.05, over * 2 + 0.015],
      side,
    );
  } else {
    // One positive fall drains toward the rear, not over the gate. The
    // overhang extends the same pitch on both sides of the envelope.
    const slope = t / p.depth;
    d.box(
      key + ".roof",
      "ShedRoof",
      "roof",
      [x, (high + low) / 2, 0],
      [w, 0.074, 2 * over * Math.hypot(1, slope)],
      { ...stock, rotateX: -Math.atan(slope) },
    );
    if (t > 0) {
      for (const s of [-1, 1]) {
        // Adjacent party-wall infills sit on different sides of their joint;
        // no duplicate coplanar triangles even at identical roof heights.
        const u = x + s * (a - 0.006);
        infill(
          d,
          key,
          key + (s < 0 ? ".westReturn" : ".eastReturn"),
          wall,
          [
            [u, h, -b],
            [u, h, b],
            [u, h + t, b],
          ],
          [s, 0, 0],
        );
      }
      d.box(
        key + ".riser",
        "Spandrel",
        wall,
        [x, h + t / 2, b - p.gauge / 2],
        [w, t, p.gauge],
        stock,
      );
    }
    if (d.level < 2) {
      d.box(
        key + ".flashing",
        "Bargeboard",
        "trim",
        [x, high + p.verge * slope - 0.02, over],
        [w, 0.13, 0.054],
        side,
      );
      if (detail >= 2) {
        const n = Math.floor(w / (detail === 3 ? 0.29 : 0.52));
        for (let j = 1; j < n; j++) {
          const at = x + w * (j / n - 0.5);
          d.beam(
            key + ".fold" + String(j),
            "RoofRib",
            "metal",
            [at, low - p.verge * slope + 0.046, -over],
            [at, high + p.verge * slope + 0.046, over],
            0.028,
            0.02,
            side,
          );
        }
      }
    }
  }
  if (d.random(key + ".chimney") < p.flues) {
    const u = x + (d.random(key + ".flank") > 0.5 ? 1 : -1) * a * 0.45;
    const z = b * (d.random(key + ".drain") - 0.62);
    const y = p.roof === "gable" ? low + t * 0.55 : low + t * (z / p.depth + 0.5);
    d.box(key + ".flue", "VentPipe", "dark", [u, y + 0.22, z], [0.133, 0.66, 0.133], side);
    if (d.level < 2)
      d.box(key + ".cap", "VentCap", "metal", [u, y + 0.554, z], [0.229, 0.044, 0.229], side);
  }
}
