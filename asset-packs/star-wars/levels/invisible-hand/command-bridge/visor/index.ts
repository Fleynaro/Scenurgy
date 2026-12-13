import type { Vec3 } from "@scenurgy/contracts";
import { add, along, diff, up, type Yard } from "../stock";
import { need } from "../identity";

/** @param f - Shared shipyard writer. @param base - One deck edge station.
 * @returns Corresponding point at each folded visor break. The entire belt
 * expands about the aft centre; adjacent panes therefore share exact edges,
 * including the two breaks where the straight sides meet the oblique cheeks. */
export function stations(f: Yard, base: Vec3) {
  const { aft, roofMountY, c } = f.p;
  const at = (k: number, y: number): Vec3 => [base[0] * k, y, aft + (base[2] - aft) * k];
  return [
    base,
    at(1, c.sill),
    at(1 + c.flaring, roofMountY * c.belt),
    at(1 - c.taper, roofMountY),
    at(1 - c.taper, c.height),
  ] as const;
}
/** @param id - Distinct window bar. @param a - Lower endpoint.
 * @param b - Upper endpoint. @param inward - Plan normal into the room.
 * The spine gets an inset dark groove and short, individually addressable
 * white ticks. The top panel is inclined in the opposite direction to the
 * bottom panel, so projecting the trim in world X or Z would lose contact. */
function stile(f: Yard, id: string, a: Vec3, b: Vec3, inward: Vec3) {
  const { mullion: w, ticks } = f.p.c;
  const d = diff(b, a),
    len = Math.hypot(...d);
  const tangent: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
  const k = tangent[0] * inward[0] + tangent[2] * inward[2];
  const n = add(inward, tangent, -k),
    r = (0.5 * w) / Math.hypot(...n);
  const at = (t: number, scale: number) => add(along(a, b, t), n, r * scale);
  f.bar(id, "mullion", "rib", a, b, w, w, inward, true);
  if (f.lod === 2) return;
  f.bar(id + ".race", "channel", "groove", at(0.08, 1), at(0.92, 1), w * 0.35, 0.034, inward);
  if (f.lod === 0)
    for (let j = 0; j < ticks; j++) {
      const t = 0.105 + (0.79 * (j + 0.5)) / ticks;
      const h = Math.min(0.019 / len, 0.22 / ticks);
      const point = (s: number) => add(at(s, 1), n, 0.021 / Math.hypot(...n));
      f.bar(
        id + ".mark." + String(j),
        "lens",
        j % 4 ? "silver" : "beam",
        point(t - h),
        point(t + h),
        w * 0.24,
        0.009,
        inward,
      );
    }
}
/** Extrude the crown, folded pressure glazing and the deck sill but leave
 * the aft interval for the independent bulkhead cartridge. The contact
 * stream holds both transparent panes and opaque pressure bars at every LOD. */
export function appendBridgeVisor(f: Yard) {
  const p = f.p,
    { c, edges } = p;
  f.name("bridge.glass", "visor", [0, 0, p.fore]);
  const divisions = [c.sides, c.corners, c.forward, c.corners, c.sides] as const;
  for (const [edge, count] of divisions.entries()) {
    const a = need(edges[edge + 1]),
      b = need(edges[(edge + 2) % edges.length]);
    const side = diff(b, a),
      length = Math.hypot(...side);
    const inward: Vec3 = [-side[2] / length, 0, side[0] / length];
    const name = "bridge.glass." + String(edge);
    f.name(name, "rail", along(a, b, 0.5));
    for (let i = 0; i < count; i++) {
      const x = stations(f, along(a, b, i / count)),
        y = stations(f, along(a, b, (i + 1) / count));
      const id = name + ".bay." + String(i);
      f.name(id, "visor", along(x[2], y[2], 0.5));
      for (const band of [0, 1, 2, 3] as const) {
        const lo = x[band],
          hi = need(x[band + 1]),
          opposite = y[band];
        const panel = [lo, opposite, need(y[band + 1]), hi];
        if (band === 0 || band === 3) {
          f.skin(
            id + (band ? ".head" : ".foot"),
            band ? "edge" : "sill",
            "rib",
            inward,
            panel,
            true,
          );
        } else {
          const suffix = band === 1 ? ".lower" : ".upper";
          f.skin(id + suffix, "pane", "glass", inward, panel, true);
          stile(f, id + suffix + ".bar", lo, hi, inward);
          if (edge === 4 && i === count - 1)
            stile(f, id + suffix + ".last", opposite, need(y[band + 1]), inward);
        }
      }
      f.bar(id + ".belt", "rail", "rib", x[2], y[2], c.rail, c.rail, inward, true);
      f.bar(id + ".toe", "sill", "dark", x[1], y[1], c.rail * 0.68, c.rail * 0.66, inward, true);
      if (f.lod < 2) {
        const lip = (t: number) => add(along(x[1], y[1], t), inward, c.rail * 0.345);
        f.bar(
          id + ".liner",
          "gasket",
          "silver",
          lip(0.035),
          lip(0.965),
          c.rail * 0.11,
          0.035,
          inward,
        );
        // No light appears in open space: each retaining clip straddles
        // the coaming and descends onto the vertical lower sill.
        if (!f.lod)
          for (let k = 0; k < 3; k++) {
            const base = add(lip((k + 0.5) / 3), up, -c.sill * 0.67);
            f.bar(
              id + ".clip." + String(k),
              "fastener",
              "rib",
              base,
              add(base, up, c.sill * 0.77),
              0.15,
              0.08,
              inward,
            );
          }
      }
    }
  }
}
