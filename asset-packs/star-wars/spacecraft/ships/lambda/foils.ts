import type { Vec3 } from "@scenurgy/contracts";
import { radians } from "../../shared/sheet-metal";
import {
  type Drawing,
  type Metal,
  lerp,
  mul,
  add,
  up,
  across,
  front,
  sides,
  hand,
} from "./surfaces";

/** @param base - Trailing edge at root. @param span - Root to tip unit axis.
 * @param normal - Local outward axis. @param length - Length on span.
 * @param sweep - Aft displacement of the leading edge. @param root - Root chord.
 * @param tip - Tip chord. @param h - Root half-thickness. @param t - Tip half-thickness.
 * @returns A local tapered frame. Whole fixture points are evaluated in the rolled
 * frame: their distances from the hub never depend on wing deployment. */
function panel(
  base: Vec3,
  span: Vec3,
  normal: Vec3,
  length: number,
  sweep: number,
  root: number,
  tip: number,
  h: number,
  t: number,
) {
  const half = (u: number) => lerp(h, t, u);
  const at = (u: number, v: number, w = 0) =>
    add(
      add(add(base, mul(span, length * u)), mul(normal, w)),
      mul(front, (root - tip - sweep) * u + lerp(root, tip, u) * v),
    );
  return { at, half, length, span, normal };
}
type Blade = ReturnType<typeof panel>;
/** @param s - Local stream. @param b - Oriented foil. Closed wedge with independent edge faces. */
function shell(s: Metal, b: Blade) {
  for (const k of sides) {
    const a = (i: number, j: number) => b.at(i, j, b.half(i) * k);
    s.sheet(mul(b.normal, k), a(0, 0), a(1, 0), a(1, 1), a(0, 1));
    const i = k === 1 ? 1 : 0;
    s.sheet(
      mul(b.span, k),
      a(i, 0),
      a(i, 1),
      b.at(i, 1, -k * b.half(i)),
      b.at(i, 0, -k * b.half(i)),
    );
    s.sheet(
      mul(front, k),
      a(0, i),
      a(1, i),
      b.at(1, i, -k * b.half(1)),
      b.at(0, i, -k * b.half(0)),
    );
  }
}
/** @param d - Current assembly. @param id - Optical owner. @param b - Frame.
 * Panel stations are fractions of local chord rather than metre offsets;
 * micro seams drop out before a distant surface would shimmer. */
function skin(d: Drawing, id: string, b: Blade) {
  const { p } = d;
  if (p.panels)
    for (const k of sides) {
      const side = id + "." + hand(k),
        n = mul(b.normal, k);
      const point = (u: number, v: number, h = 0.008) => b.at(u, v, (b.half(u) + h) * k);
      for (let i = 0; i < p.seams; i++)
        for (let j = 0; j < 3; j++) {
          const a = (i + 0.006) / p.seams,
            c = (i + 0.994) / p.seams,
            l = [0.012, 0.205, 0.808][j] ?? 0,
            r = [0.201, 0.804, 0.99][j] ?? 1;
          const part = side + ".plate" + String(i) + "x" + String(j);
          d.put(
            part,
            "skin",
            id,
            point((a + c) / 2, (l + r) / 2),
            j === 1 || i % 4 !== 1 ? "ivory" : "grey",
            (s) => {
              s.sheet(n, point(a, l), point(a, r), point(c, r), point(c, l));
            },
            1,
          );
          if ((i + j) % 3 === 0)
            d.put(
              part + ".lock",
              "seam",
              part,
              point(a, l),
              "primer",
              (s) => {
                const y = a + 0.012;
                for (let m = 0; m < 3; m++) {
                  const x = l + 0.012 + 0.011 * m;
                  s.sheet(
                    n,
                    point(y, x, 0.019),
                    point(y + 0.021, x, 0.019),
                    point(y + 0.021, x + 0.006, 0.019),
                    point(y, x + 0.006, 0.019),
                  );
                }
              },
              0,
            );
        }
      d.put(
        side + ".lip",
        "rim",
        id,
        point(0.5, 0.997),
        "metal",
        (s) => {
          s.sheet(n, point(0, 0.99), point(1, 0.99), point(1, 1), point(0, 1));
        },
        1,
      );
    }
  if (p.beacons) d.rod(id + ".lamp", "light", id, b.at(1, 0.83), b.at(1, 0.89), 0.115, "red", 1);
}
/** @param d - Assembly. @param side - Opposite signs rotate around the same
 * lengthwise bearing direction. A fixed hub carries a kinked two-segment foil. */
function wing(d: Drawing, side: number) {
  const { p, f } = d,
    h = hand(side),
    id = h + ".hub",
    pivot = f.pivot(side);
  const ring = (z: number) => add(pivot, [0, 0, z]);
  d.rod(id, "hub", "body", ring(-5.38), ring(4.17), 1.24, "ivory");
  d.solid(id, pivot, [2.22, 2.22, 11.1]);
  for (const k of sides) {
    const collar = id + "." + hand(k);
    // Do not put a cylinder cap across the front drum. The lip faces
    // the viewer but its lining and the rounded inner hub are set back.
    if (k > 0)
      d.put(collar, "rim", id, ring(5.22), "ivory", (s) => {
        const n = s.n(32, 18, 10);
        s.tube(ring(4.14), ring(5.82), 1.298, 1.346, n, false);
        s.tube(ring(5.82), ring(5.9), 1.346, 1.314, n, false);
        s.ring(ring(5.9), across, up, 1.314, 1.209, n);
      });
    else d.rod(collar, "rim", id, ring(k * 4.14), ring(k * 5.56), 1.298, "grey");
    for (let j = 0; j < p.ribs; j++) {
      const z = k * (4.18 + (1.29 * j) / p.ribs);
      d.put(
        collar + ".ring" + String(j),
        "rib",
        collar,
        ring(z),
        "metal",
        (s) => {
          const r = k > 0 ? 1.308 + (z - 4.14) * 0.029 : 1.323;
          s.tube(ring(z), ring(z + (k * 0.35) / p.ribs), r, r, 32, false);
        },
        0,
      );
    }
    if (k > 0) {
      // A recessed lining and a round decorative pod. Nothing projects
      // through the aperture, so the hinge still fits its original envelope.
      d.put(collar + ".socket", "rim", collar, ring(5.11), "shadow", (s) => {
        const n = s.n(32, 18, 10);
        for (let i = 0; i < n; i++) {
          const pt = (j: number, t: number): Vec3 => {
            const a = (2 * Math.PI * j) / n,
              r = lerp(1.125, 1.209, t);
            return add(ring(lerp(4.175, 5.9, t)), [r * Math.cos(a), r * Math.sin(a), 0]);
          };
          s.sheet(
            mul([Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n), 0], -1),
            pt(i, 0),
            pt(i + 1, 0),
            pt(i + 1, 1),
            pt(i, 1),
          );
        }
        s.ring(ring(4.176), across, up, 1.23, 0, n);
      });
      d.put(collar + ".end", "hub", collar, ring(5.19), "grey", (s) => {
        const n = s.n(32, 18, 10),
          sections = s.n(7, 4, 2);
        s.tube(ring(4.17), ring(5.11), 0.79, 0.943, n, false);
        // The outline follows a quarter ellipse. Analytic normals avoid a
        // banded appearance without a full tessellated sphere on each side.
        for (let i = 0; i < n; i++)
          for (let j = 0; j < sections; j++) {
            const point = (a: number, b: number): Vec3 => {
              const v = (a * 2 * Math.PI) / n,
                phi = (1.041 * b) / sections;
              const r = 0.943 * Math.cos(phi);
              return add(ring(5.11 + 0.986 * Math.sin(phi)), [r * Math.cos(v), r * Math.sin(v), 0]);
            };
            const v = point(i, j),
              w = point(i + 1, j),
              x = point(i + 1, j + 1),
              y = point(i, j + 1);
            const normal = (u: Vec3): Vec3 => [
              u[0] - pivot[0],
              u[1] - pivot[1],
              (u[2] - pivot[2] - 5.11) * 0.915,
            ];
            s.sheet(normal(v), v, w, x, y, normal);
          }
      });
      d.put(collar + ".cap", "panel", collar, ring(5.935), "dark", (s) => {
        const n = s.n(32, 18, 10);
        s.ring(ring(5.962), across, up, 0.478, 0.403, n);
        s.tube(ring(5.892), ring(5.96), 0.447, 0.403, n);
      });
      // Two shallow silver bezels sit in each dark recessed hub. Keep
      // them on the fixed collar, not on the rotating outer wings. No
      // proxy, extra mechanism or Far geometry is needed for a decal.
      for (const s of sides) {
        const offset: Vec3 = [s * side * 0.177, 0, 0];
        d.rod(
          collar + (s < 0 ? ".inner" : ".outer"),
          "bezel",
          collar + ".cap",
          add(ring(5.93), offset),
          add(ring(5.994), offset),
          0.123,
          "metal",
          1,
          0.105,
        );
      }
      continue;
    }
    d.rod(
      collar + ".socket",
      "rim",
      collar,
      ring(5.55 * k),
      ring(5.69 * k),
      1.12,
      "primer",
      1,
      1.04,
    );
    d.rod(collar + ".end", "hub", collar, ring(5.68 * k), ring(5.91 * k), 0.85, "dark", 2, 0.7);
    d.rod(collar + ".cap", "panel", collar, ring(5.9 * k), ring(6 * k), 0.57, "grey", 1, 0.44);
  }
  const angle = lerp(180 - p.spread, p.cant, p.fold / 100);
  const axis = (a: number): Vec3 => [side * Math.sin(radians(a)), Math.cos(radians(a)), 0];
  const a = angle + p.kink;
  const elbow = panel(ring(-4.65), axis(a), axis(a + 90), 3.28, 0, 9.3, 9.3, 0.48, 0.32);
  const blade = panel(
    elbow.at(1, 0),
    axis(angle),
    axis(angle + 90),
    p.wingLength,
    p.sweep,
    9.3,
    p.tip,
    0.32,
    0.105,
  );
  const arm = h + ".arm",
    tip = h + ".wing";
  d.put(arm, "arm", id, elbow.at(0.5, 0.5), "grey", (s) => {
    shell(s, elbow);
  });
  d.put(tip, "wing", arm, blade.at(0.5, 0.5), p.panels ? "primer" : "ivory", (s) => {
    shell(s, blade);
  });
  skin(d, tip, blade);
  // Four slices approximate each taper; no broad AABB plugging a passage
  // when the foil has folded. Roll around Z, unlike the stair's X pitch.
  for (const [part, section, theta] of [
    [arm, elbow, a],
    [tip, blade, angle],
  ] as const) {
    for (let i = 0; i < 4; i++) {
      const u = (i + 0.5) / 4;
      d.solid(
        part,
        section.at(u, 0.5),
        [section.half(u) * 2, section.length / 4, section.at(u, 1)[2] - section.at(u, 0)[2]],
        0,
        -side * radians(theta),
        "strip" + String(i),
      );
    }
  }
}
/** @param d - Airframe. A swept fixed centre fin above the passenger module;
 * the base is wider than the foil and carries the service vents. */
export function foils(d: Drawing) {
  const { p } = d;
  const keel = panel(
    [0, 5.24, -9.49],
    up,
    across,
    p.finHeight + 0.62,
    p.finSweep,
    10.97,
    p.finChord,
    0.62,
    0.147,
  );
  d.put("dorsal", "fin", "body", keel.at(0.5, 0.5), p.panels ? "primer" : "ivory", (s) => {
    shell(s, keel);
  });
  skin(d, "dorsal", keel);
  for (let i = 0; i < 4; i++) {
    const u = (i + 0.5) / 4;
    d.solid(
      "dorsal",
      keel.at(u, 0.5),
      [keel.half(u) * 2, keel.length / 4, keel.at(u, 1)[2] - keel.at(u, 0)[2]],
      0,
      0,
      "root" + String(i),
    );
  }
  for (const k of sides) {
    const id = hand(k) + ".heel";
    d.box(id, "flange", "dorsal", [k * 0.636, 5.68, -4.11], [0.28, 0.92, 10.33], "ivory", 1);
    for (let i = 0; i < p.vents; i++)
      d.box(
        id + ".slit" + String(i),
        "vent",
        id,
        [k * 0.782, 5.78, -0.15 - (i * 2.53) / p.vents],
        [0.055, 0.46, 1.57 / p.vents],
        "shadow",
        0,
      );
    wing(d, k);
  }
}
