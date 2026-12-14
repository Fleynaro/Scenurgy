import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  across,
  add,
  cross,
  front,
  mul,
  radians,
  sub,
  tau,
  up,
  type Piece,
  type Put,
} from "../../shared/sheet-metal";
import { astromechAnchor, astromechBay } from "../../shared/astromech-well";
import { layout, proportions, type Skin } from "./layout";
import { exterior, type Refit, type Role, type Coat } from "./refit-controls";
import { cabin } from "./cockpit";

export type Component = Piece<Refit, Role, Coat>;
export type Place = Put<Refit, Role, Coat>;
export const signs = [-1, 1] as const;
const origin: Vec3 = [0, 0, 0];
/** @param p - Airframe dimensions. @returns One drawing frame (+Z nose,
 * +Y up). Utility coordinates here are unscaled; convert to metres only
 * once, at the geometry / socket / collision boundary. */
export function refitFrame(p: Refit) {
  const scale = p.length / 11,
    lip: Vec3 = [0, 1.57 + p.rise / 100, -1.054],
    floor = astromechAnchor(lip, 1),
    aft = lip[2] - astromechBay.halfLength,
    fore = lip[2] + astromechBay.halfLength,
    half = astromechBay.halfWidth,
    sill = 1.496,
    width = 0.00485 * p.canopyWidth,
    rise = 0.0067 * p.canopyHeight,
    rear = -0.602,
    hinge = 1.38 + (p.canopyLength - 100) * 0.009,
    angle = radians(p.opening),
    c = Math.cos(angle),
    s = Math.sin(angle);
  // Only the windscreen and its trim rotate, never the sill or pilot.
  const move = ([x, y, z]: Vec3): Vec3 => [
    x,
    sill + c * (y - sill) - s * (z - hinge),
    hinge + s * (y - sill) + c * (z - hinge),
  ];
  const seat: Vec3 = [0, 1.117, -0.054 + p.seatSlide / 100],
    eye: Vec3 = [0, 1.777, seat[2] - 0.044];
  // Section widths are shared between the sill, floor returns and glass:
  // the canopy footprint is the actual hole, not an ellipse hiding a box.
  const bubble = [
    [rear, 0.67, 0.48],
    [-0.51, 0.88, 0.83],
    [-0.376, 0.97, 0.91],
    [-0.19, 1, 1],
    [0.08, 1, 0.978],
    [0.415, 0.97, 0.846],
    [0.69, 0.9, 0.65],
    [0.69 + (hinge - 0.69) * 0.55, 0.64, 0.4],
    [hinge - 0.07, 0.29, 0.16],
    [hinge, 0.1, 0.05],
  ].map(([z = 0, w = 0, h = 0]) => ({ z, w: w * width, h: h * rise }));
  return {
    scale,
    lip,
    floor,
    aft,
    fore,
    half,
    sill,
    width,
    rise,
    rear,
    hinge,
    angle,
    move,
    seat,
    eye,
    bubble,
  };
}
export type Frame = ReturnType<typeof refitFrame>;
/** @param p - Admitted controls. @returns Identical tip/wing/nose seams to
 * v1, but with a recessed, luminous drive between the nacelle and spindle. */
export function retainedSkins(p: Refit): Skin[] {
  const base = exterior(p),
    { radius } = proportions(base);
  return layout(base)
    .filter((s) => s.name !== "hull" && !s.name.startsWith("canopy") && s.name !== "collar")
    .map((s) => {
      if (s.structure === "finial")
        return {
          ...s,
          finish: "paint",
          profile: s.profile.map(
            ([z, r]) =>
              [z, z === -0.43 ? 0.4 * radius : r, z === -0.43 ? 0.4 * radius : r] as const,
          ),
        };
      if (s.structure === "nacelle")
        return {
          ...s,
          profile: [
            [-0.43, 0.86 * radius, 0.86 * radius],
            [-0.23, 0.89 * radius, 0.89 * radius],
            [0.41, 0.94 * radius, 0.94 * radius],
            ...s.profile.slice(3),
          ],
        };
      return s;
    });
}
/** Each station closes around the keel but stops exactly at the opening
 * on top. Closed spans interpolate to the keel centreline. The old solid
 * shell is never emitted under glass, seat or resident. */
interface Station {
  z: number;
  beam: number;
  y: number;
  drop: number;
  top: number;
  cut: number;
}
function shell(p: Refit, f: Frame, put: Place) {
  const b = p.bodyWidth / 100,
    { aft, fore, lip, half, sill, bubble } = f;
  const station = (
    z: number,
    beam: number,
    y: number,
    drop: number,
    top: number,
    cut = 0,
  ): Station => ({ z, beam, y, drop, top, cut });
  // Raise the shoulder continuously around the socket rather than
  // perching a rectangular box on the spine. The frame origin remains
  // the shared R-series datum, 91 mm below the load-out panel.
  const deck = lip[1] + 0.091;
  const rows = [
    station(-2.05, 0.00265 * p.waist, 1.04, 0.265, 1.305),
    station(-1.73, 0.00437 * p.waist, 1.04, 0.38, 1.481),
    station(-1.5, 0.585 * b, 1.02, 0.443, deck - 0.045, 0.322),
    station(aft, 0.652 * b, 1.01, 0.485, deck, half),
    station(fore, 0.735 * b, 0.96, 0.631, deck, half),
    station(-0.684, 0.77 * b, 0.94, 0.66, deck - 0.061, half),
    station(-0.633, 0.782 * b, 0.918, 0.68, sill, f.width * 0.67),
    ...bubble.map(({ z, w }) => {
      const t = (z - f.rear) / (f.hinge - f.rear);
      return station(
        z,
        (0.8 + 0.168 * t) * b,
        0.8 + 0.106 * Math.max(0, (0.08 - z) / 0.634),
        0.8 - 0.12 * Math.max(0, (0.08 - z) / 0.634) - 0.06 * Math.max(0, z - 0.42),
        sill,
        w,
      );
    }),
    station(f.hinge + 0.076, 0.964 * b, 0.778, 0.727, 1.491),
    station(1.94, 0.956 * b, 0.77, 0.69, 1.444),
    station(2.53, 0.875 * b, 0.76, 0.57, 1.33),
  ];
  put("hull", "fuselage", undefined, origin, "paint", (s) => {
    const count = s.n(10, 6, 3);
    for (const sign of signs) {
      // Use a longitudinal finite difference for specular continuity, including
      // the change from an ordinary ellipse to an open upper quarter-ellipse.
      const arc = (r: Station, i: number): Vec3 => {
        const a = (i * Math.PI) / (2 * count),
          rim = i >= 0 ? r.cut : 0;
        return [
          sign * (rim + (r.beam - rim) * Math.cos(a)),
          r.y + Math.sin(a) * (i < 0 ? r.drop : r.top - r.y),
          r.z,
        ];
      };
      const grid = rows.map((r, k) =>
        Array.from({ length: 2 * count + 1 }, (_, j) => {
          const i = j - count,
            a = (i * Math.PI) / (2 * count);
          const tangent: Vec3 = [
            -sign * (r.beam - (i >= 0 ? r.cut : 0)) * Math.sin(a),
            (i < 0 ? r.drop : r.top - r.y) * Math.cos(a),
            0,
          ];
          const along = sub(arc(rows[k + 1] ?? r, i), arc(rows[k - 1] ?? r, i));
          return { point: arc(r, i), normal: mul(cross(tangent, along), sign) };
        }),
      );
      for (const [k, row] of grid.entries()) {
        const next = grid[k + 1],
          a = rows[k],
          b = rows[k + 1];
        if (!next || !a || !b) continue;
        for (const [j, start] of row.entries()) {
          const end = row[j + 1],
            tip = next[j + 1],
            base = next[j];
          if (!end || !tip || !base) continue;
          // A loft strip is ruled in Z. Orient it from the transverse
          // section, never the Z slope of a neighbouring (possibly steep)
          // bridge. Give the short transverse bulkhead its own hard crease.
          const out: Vec3 = [start.normal[0], start.normal[1], 0];
          const sharp = j >= count && a.z >= fore && a.z < f.rear;
          s.sheet(
            out,
            start.point,
            end.point,
            tip.point,
            base.point,
            sharp
              ? undefined
              : (v) =>
                  v === start.point
                    ? start.normal
                    : v === end.point
                      ? end.normal
                      : v === tip.point
                        ? tip.normal
                        : base.normal,
          );
        }
        if (a.cut && b.cut && (b.z <= aft || (a.z >= fore && b.z <= f.rear))) {
          s.sheet(
            up,
            [0, a.top, a.z],
            [sign * a.cut, a.top, a.z],
            [sign * b.cut, b.top, b.z],
            [0, b.top, b.z],
          );
        } else if ((a.cut === 0) !== (b.cut === 0)) {
          const rim = a.cut ? a : b,
            crest = a.cut ? b : a;
          s.sheet(
            up,
            [0, crest.top, crest.z],
            [0, rim.top, rim.z],
            [sign * rim.cut, rim.top, rim.z],
          );
        }
      }
    }
  });
  const { radius, offset } = proportions(exterior(p));
  for (const sign of signs) {
    const side = sign < 0 ? "port" : "starboard",
      at: Vec3 = [sign * offset, 0.677, -0.43],
      pod = side + ".nacelle";
    put(side + ".outlet", "drive", pod, at, "steel", (s) => {
      const n = s.n(40, 24, 12);
      s.ring(at, across, up, 0.86 * radius, 0.4 * radius, n);
      s.tube(at, add(at, [0, 0, 0.056]), 0.902 * radius, 0.914 * radius, n, false);
      s.ring(at, across, up, 0.902 * radius, 0.86 * radius, n);
    });
    put(side + ".jet", "drive", side + ".outlet", at, "drive", (s) => {
      s.ring(add(at, [0, 0, -0.007]), across, up, 0.799 * radius, 0.506 * radius, s.n(40, 24, 12));
    });
    put(
      side + ".flange",
      "rim",
      pod,
      at,
      "silver",
      (s) => {
        const n = s.n(40, 24, 12);
        s.tube(
          add(at, [0, 0, 0.055]),
          add(at, [0, 0, 0.148]),
          0.918 * radius,
          0.89 * radius,
          n,
          false,
        );
        s.tube(add(at, [0, 0, -0.016]), at, 0.437 * radius, 0.45 * radius, n, false);
        s.ring(add(at, [0, 0, -0.016]), across, up, 0.437 * radius, 0.388 * radius, n);
      },
      1,
    );
  }
}
function well(p: Refit, f: Frame, put: Place) {
  const { aft, fore, lip, floor, half } = f;
  const point = (x: number, z: number, top = false): Vec3 => [
    x,
    top ? lip[1] + 0.091 : floor[1],
    z,
  ];
  put("socket", "socket", "hull", floor, "inset", (s) => {
    s.sheet(up, point(-half, aft), point(half, aft), point(half, fore), point(-half, fore));
    for (const side of signs) {
      const x = half * side,
        z = side < 0 ? aft : fore;
      s.sheet(
        mul(front, -side),
        point(-half, z),
        point(half, z),
        point(half, z, true),
        point(-half, z, true),
      );
      s.sheet(
        mul(across, -side),
        point(x, aft),
        point(x, fore),
        point(x, fore, true),
        point(x, aft, true),
      );
    }
  });
  // All eight chassis fit with their feet on the shared deck datum. Keep
  // the full rectangular mouth clear to pull the unit out for maintenance.
  put(
    "socket.rails",
    "frame",
    "socket",
    floor,
    "steel",
    (s) => {
      // Flush tracks face inwards without taking any volume away from
      // the standard resident's rectangular maintenance envelope.
      for (const side of signs) {
        const x = side * (half - 0.001);
        for (const z of [-0.19, 0.19])
          s.box([x, floor[1] + 0.4, lip[2] + z], [0.002, 0.735, 0.028]);
      }
      for (const side of signs)
        s.box([0, floor[1] + 0.463, lip[2] + side * 0.308], [0.82, 0.041, 0.002]);
    },
    1,
  );
  if (!p.collar) return;
  const crown = add(lip, [0, 0.111, 0]);
  put("socket.shroud", "plate", "socket", crown, "paint", (s) => {
    const n = s.n(40, 24, 16);
    const rim = (i: number) => {
      const a = (tau * i) / n,
        x = Math.cos(a),
        z = Math.sin(a),
        m = Math.max(Math.abs(x), Math.abs(z));
      const dx = (half * x) / m,
        dz = (astromechBay.halfLength * z) / m;
      return {
        outer: add(lip, [dx, 0.091, dz]),
        edge: add(crown, [x * 0.304, 0, z * 0.304]),
        inner: add(crown, [x * 0.273, 0, z * 0.273]),
      };
    };
    for (let i = 0; i < n; i++) {
      const a = rim(i),
        b = rim(i + 1);
      s.sheet(up, a.outer, b.outer, b.edge, a.edge);
      s.sheet(up, a.edge, b.edge, b.inner, a.inner);
    }
  });
  put("socket.collar", "collar", "socket.shroud", crown, "silver", (s) => {
    const n = s.n(40, 24, 16),
      top = add(crown, [0, 0.025, 0]);
    s.tube(crown, top, 0.303, 0.292, n, false);
    // Face normals point into the open bearing, not into the collar wall.
    for (let i = 0; i < n; i++) {
      const radial = (j: number): Vec3 => [
        0.271 * Math.cos((tau * j) / n),
        0,
        0.271 * Math.sin((tau * j) / n),
      ];
      const a = radial(i),
        b = radial(i + 1);
      s.sheet(mul(a, -1), add(top, a), add(top, b), add(crown, b), add(crown, a));
    }
    s.ring(top, across, mul(front, -1), 0.292, 0.271, n);
  });
}
/** @param skins - Existing airframe. @param put - Piece sink.
 * Keep the narrow dark inlays on the chrome nose itself, not on either
 * nacelle. The 45 degree meridian belongs to both the 40 and 24 sided
 * lofts. A tiny raised centre and tucked edges follow the taper exactly
 * at each station, including custom width and overall length. */
function noseInlays(skins: readonly Skin[], put: Place) {
  const profile = skins.find((skin) => skin.name === "nose")?.profile;
  if (!profile) return;
  for (const side of signs) {
    const rows = profile.slice(1, 4).map(([z, x, y, offset = 0], i) => {
      const angle = i === 1 ? 0.089 : 0.049;
      const point = (a: number, r: number): Vec3 => [
        side * (x + r) * Math.cos(Math.PI / 4 + a),
        offset + (y + r) * Math.sin(Math.PI / 4 + a),
        z,
      ];
      return [point(-angle, -0.004), point(0, 0.024), point(angle, -0.004)] as const;
    });
    const first = rows[0],
      last = rows[2];
    if (!first || !last) continue;
    put(
      side < 0 ? "port.inlay" : "starboard.inlay",
      "noseInset",
      "nose",
      first[1],
      "inset",
      (s) => {
        for (const [i, row] of rows.entries()) {
          const next = rows[i + 1];
          if (!next) continue;
          const normal: Vec3 = [side, 1, 0.4];
          s.sheet(normal, row[0], row[1], next[1], next[0]);
          s.sheet(normal, row[1], row[2], next[2], next[1]);
        }
        s.sheet(front, ...last);
        s.sheet(mul(front, -1), ...first);
      },
      1,
    );
  }
}
/** @param quality - Near instrument stock. Only the emitted facets vary.
 * @param p - Airframe. @param skins - Retained loft profiles. @returns Stable owners and deferred fabrication,
 * shared between declaration and generation so LOD cannot drift. */
export function drawing(
  p: Refit,
  skins: readonly Skin[],
  quality: GalleryGeometryQuality = "standard",
) {
  const parts: Component[] = [],
    f = refitFrame(p);
  const put: Place = (name, role, parent, centre, coat, draw, through = 2) =>
    parts.push({ name, role, parent, centre, coat, draw, through });
  shell(p, f, put);
  noseInlays(skins, put);
  well(p, f, put);
  cabin(p, f, put, quality);
  return parts;
}
/** @param inputs - Validated N-1 controls. @returns Unparented metric
 * reference points for camera placement, seating and independent docking.
 * The lip is not the contact plane: always place the feet at astromech. */
export function n1Anchors(inputs: Refit) {
  const f = refitFrame(inputs);
  return {
    lip: mul(f.lip, f.scale),
    astromech: mul(f.floor, f.scale),
    ...(inputs.interior ? { seat: mul(f.seat, f.scale), eye: mul(f.eye, f.scale) } : {}),
  };
}
