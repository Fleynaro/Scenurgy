import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { add, cross, front, mid, mul, sub } from "../../shared/panel-writer";
import type { Box } from "../../shared/tie/construction";
import { unit, type Layout, type Put } from "../../shared/tie/drawing";
import { mounting } from "../../shared/tie/mounting";
import { stations, type BomberControls } from "./parameters";

type Sign = -1 | 1;
const sides = [-1, 1] as const;
/** Two independently configurable oblique returns meeting a flat waist.
 * The same stations drive rails, contact boxes and the two parked ports.
 * @param side - Pilot side −X or auxiliary side +X. @param band - Lower,
 * flat or upper panel. @returns A bilinear chart from strip coordinates
 * to deck-relative metres. U=0 is the waist, V=0 is the trailing edge. */
function section(p: BomberControls, side: Sign, band: Sign | 0) {
  const { r, q, pitch, cy, hubZ } = stations(p);
  const x = side < 0 ? 0 : pitch,
    radius = side < 0 ? r : q,
    centre = x + (side * p.span) / 2;
  const root: Vec3 = [centre, cy + ((band || -1) * p.centreBand) / 2, hubZ];
  // The folded tips can approach the barrel's X tangent but never cross it.
  // Keep an independent frame allowance for the thickest cap strip.
  const fold = ((p.span / 2 - radius - 0.13) * (band < 0 ? p.lowerFold : p.upperFold)) / 100;
  const tip: Vec3 =
    band === 0
      ? [centre, cy + p.centreBand / 2, hubZ]
      : [centre - side * fold, band > 0 ? p.height : 0, hubZ - p.sweep];
  const sweep = sub(tip, root),
    height = Math.hypot(sweep[0], sweep[1]);
  // For the lower return the path runs down; flip the rotated tangent to
  // keep the positive longitudinal reference on the same exterior face.
  const normal = unit([side * Math.abs(sweep[1]), -side * Math.sign(sweep[1]) * sweep[0], 0]);
  const chord = (u: number) => p.chord * (1 + (band ? p.taper / 100 - 1 : 0) * u);
  const point = (u: number, v: number, d = 0): Vec3 =>
    add(add(root, mul(sweep, u)), [side * d, 0, (v - 0.5) * chord(u)]);
  const wing = side === -1 ? "port" : "starboard",
    id = wing + (band < 0 ? ".lower" : band > 0 ? ".upper" : "");
  return {
    root,
    tip,
    height,
    normal,
    point,
    wing,
    id,
    chord,
    origin: [x, cy, hubZ] as Vec3,
    radius,
  };
}

/** @param p - Design in metres. @returns The midpoint of each lower edge.
 * An X-thickness extrusion gives perfectly level contact even at steep folds. */
export const feet = (p: BomberControls) => sides.map((s) => section(p, s, -1).tip);

/** @param p - Hull parameters. @param put - Shared semantic part writer.
 * Two real, independently mapped photovoltaic plates per face, split by a
 * conductor. Use a single smooth material for the backing hull; the raised
 * metal edges, dark cells and fine contacts are separate optical surfaces. */
export function collectors(p: BomberControls, l: Layout, put: Put) {
  for (const side of sides) {
    const mount = section(p, side, 0);
    for (const band of [0, -1, 1] as const) {
      const { id, wing, root, tip, point, normal, height, chord } = section(p, side, band);
      const half = p.gauge / 2,
        tail = mid(root, tip),
        rim = p.rim / height;
      put(id, band === 0 ? "wing" : "frame", band === 0 ? "pod" : wing, tail, "edge", (w) => {
        for (const k of sides) {
          w.sheet(
            mul(normal, k),
            point(0, 0, k * half),
            point(1, 0, k * half),
            point(1, 1, k * half),
            point(0, 1, k * half),
          );
          const v = (k + 1) / 2;
          w.sheet(
            mul(front, k),
            point(0, v, -half),
            point(0, v, half),
            point(1, v, half),
            point(1, v, -half),
          );
        }
      });
      // Do not draw two coincident end caps at the bend. Only free ends close.
      if (band)
        put(
          id + ".end",
          p.parked && band < 0 ? "cleat" : "rail",
          id,
          tip,
          p.parked && band < 0 ? "joint" : "hull",
          (w) => {
            w.sheet(
              [0, band, 0],
              point(1, 0, -half),
              point(1, 0, half),
              point(1, 1, half),
              point(1, 1, -half),
            );
          },
        );
      const divide = p.ribStation / 100;
      for (const face of sides) {
        const out = mul(normal, face),
          prefix = id + (face > 0 ? ".outside" : ".inside");
        const surface = (u: number, v: number, d: number) => point(u, v, face * (half + d));
        const inner = (u: number, zone: Sign, t: number, d: number) => {
          const width = chord(u),
            trim = p.rim / width,
            divider = p.spoke / (2 * width);
          const a = zone < 0 ? trim : divide + divider,
            b = zone < 0 ? divide - divider : 1 - trim;
          return surface(u, a + (b - a) * t, d);
        };
        for (const zone of sides) {
          const tag = prefix + (zone < 0 ? ".aft" : ".fore"),
            anchor = inner(0.5, zone, 0.5, 0.006);
          // Small gaps between rails, cells and conductor strips eliminate
          // depth fights. The full frame, not the cell array, lies on the deck.
          put(tag, "cell", id, anchor, "cell", (w) => {
            w.sheet(
              out,
              inner(rim, zone, 0, 0.006),
              inner(1 - rim, zone, 0, 0.006),
              inner(1 - rim, zone, 1, 0.006),
              inner(rim, zone, 1, 0.006),
            );
          });
          put(
            tag + ".rim",
            "rail",
            tag,
            anchor,
            "hull",
            (w) => {
              for (const k of [0, 1]) {
                const u = k ? 1 - rim : rim;
                if (w.level === 1) {
                  const u1 = u + (k ? -0.015 : 0.015);
                  w.sheet(
                    out,
                    inner(u, zone, 0, 0.014),
                    inner(u, zone, 1, 0.014),
                    inner(u1, zone, 1, 0.014),
                    inner(u1, zone, 0, 0.014),
                  );
                  continue;
                }
                // The raised transverse bezel only needs two sloping strips; its
                // underside is completely occluded by the substrate.
                const e = ((k ? -1 : 1) * 0.022) / height;
                for (const sign of sides)
                  w.sheet(
                    out,
                    inner(u, zone, 0, 0.029),
                    inner(u, zone, 1, 0.029),
                    inner(u + e * sign, zone, 1, 0.007),
                    inner(u + e * sign, zone, 0, 0.007),
                  );
                w.bar(inner(rim, zone, k, 0.022), inner(1 - rim, zone, k, 0.022), out, 0.04, 0.035);
              }
            },
            1,
          );
          if (p.channels > 0)
            put(
              tag + ".traces",
              "fin",
              tag,
              anchor,
              "conductor",
              (w) => {
                // Bill each finite strip to the owning collector; avoid a mesh and
                // an over-sized tile per rail. At distance let the PBR weave dominate.
                for (let j = 1; j <= p.channels; j++) {
                  const v = j / (p.channels + 1),
                    b = 0.003;
                  w.sheet(
                    out,
                    inner(rim, zone, v, 0.009),
                    inner(1 - rim, zone, v, 0.009),
                    inner(1 - rim, zone, v + b, 0.009),
                    inner(rim, zone, v + b, 0.009),
                  );
                }
              },
              0,
            );
        }
        const a = surface(0.044, divide, 0.027),
          b = surface(0.956, divide, 0.027);
        put(prefix + ".beam", "spoke", id, mid(a, b), "metal", (w) => {
          w.bar(a, b, out, p.spoke * 0.73, 0.06);
        });
        put(
          prefix + ".stripe",
          "trim",
          id,
          mid(a, b),
          "hull",
          (w) => {
            w.bar(add(a, mul(out, 0.031)), add(b, mul(out, 0.031)), out, p.spoke * 0.33, 0.018);
          },
          1,
        );
        if (band !== 0) {
          const centre = surface(0.04, 0.5, 0.018);
          put(
            prefix + ".strip",
            "seam",
            id,
            centre,
            "joint",
            (w) => {
              w.bar(surface(0.04, 0.05, 0.018), surface(0.04, 0.95, 0.018), out, 0.041, 0.037);
            },
            1,
          );
          // Counted silhouettes without one expensive bolt mesh per rib.
          put(
            prefix + ".hinge",
            "vent",
            id,
            centre,
            "metal",
            (w) => {
              for (let i = 0; i < 14; i++) {
                const t = 0.08 + (0.84 * (i + 0.5)) / 14;
                w.sheet(
                  out,
                  surface(0.022, t, 0.04),
                  surface(0.056, t, 0.04),
                  surface(0.056, t + 0.012, 0.04),
                  surface(0.022, t + 0.012, 0.04),
                );
              }
            },
            0,
          );
        }
      }
    }
    // Use the very same telescopic pylon and hub as the fighter, rooted on
    // the appropriate cylinder rather than stretching one giant central bar.
    mounting({ ...p, radius: mount.radius }, l, put, side, mount.wing, mount.origin);
  }
}

/** @param box - Emit one short yaw-free box per chord interval. A rolled
 * box covers the return without filling the space beneath it. The small
 * end trim removes the vertical thickness projection at the contact plane. */
export function collectorContacts(p: BomberControls, box: Box) {
  for (const side of sides) {
    for (const band of [0, -1, 1] as const) {
      const { id, root, tip, height, point, chord } = section(p, side, band);
      const angle = Math.atan2(
        (root[0] - tip[0]) * Math.sign(tip[1] - root[1]),
        Math.abs(tip[1] - root[1]),
      );
      const count = band === 0 ? 1 : 4;
      const trim = (p.gauge * Math.abs(Math.tan(angle))) / 2;
      for (let i = 0; i < count; i++) {
        const d = i === count - 1 ? trim : 0;
        box(
          id,
          "strip" + String(i),
          point((i + 0.5) / count - d / (2 * height), 0.5),
          [p.gauge, height / count - d, chord(i / count)],
          [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)],
        );
      }
    }
    const { wing, origin, radius } = section(p, side, 0),
      run = p.span / 2 - radius + 0.06;
    box(wing + ".spar", "spar", add(origin, [side * (p.span / 2 - run / 2), 0, 0]), [
      run,
      p.spar * 2.5,
      p.spar * 2.5,
    ]);
  }
}

/** Fit the actual bent silhouette rather than a symmetric box around the
 * off-centre seat. With the camera looking back along N at distance D, a
 * point projects inside a frustum plane iff |v - centre| <= k (D - dot(N,p)).
 * Pair the maximum constraints to solve both pan and minimum D in one pass.
 * The cross-axis represents the shared 16:9 inspection viewport. */
export function exteriorCamera(p: BomberControls): GalleryStage["camera"] {
  const { cy, pitch, hubZ, end, nose } = stations(p);
  const n = unit([-0.5, 0.166, 0.88]),
    right = unit([n[2], 0, -n[0]]),
    up = cross(n, right);
  const centre: Vec3 = [pitch / 2, cy, hubZ],
    points: Vec3[] = [];
  for (const side of sides) {
    for (const band of sides) {
      const { point } = section(p, side, band);
      for (const u of [0, 1]) for (const v of [0, 1]) points.push(point(u, v, p.gauge / 2 + 0.065));
    }
    points.push(add(section(p, side, 0).tip, [side * 0.3, 0, 0]));
  }
  // The cylindrical fittings are bounded independently so a long stern or
  // raised hatch cannot disappear even when the foil chord is very short.
  for (const x of [0, pitch])
    for (const z of [end - 0.13, nose + 0.22])
      for (const v of sides) points.push([x, cy + v * 1.51, z]);
  points.push([
    0,
    cy + p.radius + (p.hatch + 0.08) * Math.sin((p.opening * Math.PI) / 180) + 0.15,
    -p.hatch / 2,
  ]);
  const dot = (u: Vec3, v: Vec3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const fit = (dir: Vec3, k: number) => {
    let upper = -Infinity,
      lower = -Infinity;
    for (const pt of points) {
      const rel = sub(pt, centre),
        depth = dot(n, rel) * k,
        v = dot(dir, rel);
      upper = Math.max(upper, v + depth);
      lower = Math.max(lower, -v + depth);
    }
    return { distance: (upper + lower) / (2 * k), pan: (upper - lower) / 2 };
  };
  const fov = 0.528,
    slope = Math.tan(fov / 2) * 0.87;
  const x = fit(right, (slope * 16) / 9),
    y = fit(up, slope);
  const target = add(centre, add(mul(right, x.pan), mul(up, y.pan)));
  return [...add(target, mul(n, Math.max(x.distance, y.distance))), ...target, fov];
}
