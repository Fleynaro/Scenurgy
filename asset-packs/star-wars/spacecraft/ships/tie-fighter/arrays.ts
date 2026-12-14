import { mounting } from "../../shared/tie/mounting";
import type { Vec3 } from "@scenurgy/contracts";
import { across, add, mid, mul, sub } from "../../shared/panel-writer";
import type { Layout, Put } from "../../shared/tie/drawing";
import type { TieControls } from "../../shared/tie/parameters";

/** @param p - Admitted controls. @param side - Signed X direction. @param k - Corner
 * counter travelling around the section. @param inset - Border contraction in metres.
 * @returns A point in the plane of the vertical panel. Both contact and skin use the
 * two flat edges at Y=0 and Y=height, regardless of chord and taper. */
export function corner(p: TieControls, side: number, k: number, inset = 0): Vec3 {
  const i = k % 6,
    hi = p.height / 2,
    tip = i === 0 || i === 3;
  const sign = i === 0 || i === 1 || i === 5 ? 1 : -1;
  return [
    (side * p.span) / 2,
    hi + (tip ? 0 : i <= 2 ? 1 : -1) * (hi - inset),
    sign * (p.chord / 2 - inset) * (tip ? 1 : p.taper / 100),
  ];
}
/** Build one mirrored wing as six real triangular photovoltaic panels between
 * two raised trusses. Cables use thin, front-facing strips in local metres,
 * not a tiny texture magnified to the size of the foil.
 * @param side - −1 port / +1 starboard. */
export function array(p: TieControls, l: Layout, put: Put, side: number) {
  const id = side < 0 ? "port" : "starboard",
    cx = (side * p.span) / 2,
    hub: Vec3 = [cx, l.cy, 0],
    normal = mul(across, side),
    half = p.gauge / 2;
  const at = (v: Vec3, d: number) => add(v, mul(normal, d));
  const join = (a: Vec3, b: Vec3, t: number) => add(a, mul(sub(b, a), t));
  // Ring and polygon agree on their shared 3D corners. Offset the inner skin
  // by 36% of rail thickness so the frame occludes the raw collector edge.
  const cellDepth = 0.36 * half;
  put(id, "wing", "pod", hub, "edge", (w) => {
    for (let i = 0; i < 6; i++) {
      const a = corner(p, side, i),
        b = corner(p, side, i + 1);
      w.sheet(sub(mid(a, b), hub), at(a, -half), at(b, -half), at(b, half), at(a, half));
    }
  });
  for (let i = 0; i < 6; i++) {
    const a = corner(p, side, i),
      b = corner(p, side, i + 1),
      c = corner(p, side, i, p.rim),
      d = corner(p, side, i + 1, p.rim);
    const edge = id + ".edge" + String(i),
      cell = id + ".panel" + String(i);
    put(edge, "rail", id, mid(a, b), p.parked && i === 4 ? "joint" : "hull", (w) => {
      for (const s of [-1, 1])
        w.sheet(mul(normal, s), at(a, s * half), at(b, s * half), at(d, s * half), at(c, s * half));
      w.sheet(sub(hub, mid(c, d)), at(c, half), at(d, half), at(d, -half), at(c, -half));
    });
    put(cell, "cell", id, join(hub, mid(c, d), 2 / 3), "cell", (w) => {
      for (const s of [-1, 1])
        w.sheet(mul(normal, s), at(hub, s * cellDepth), at(c, s * cellDepth), at(d, s * cellDepth));
    });
    if (p.channels > 0)
      put(
        cell + ".grid",
        "fin",
        cell,
        mid(hub, mid(c, d)),
        "conductor",
        (w) => {
          // Interpolate parallel to the outer edge. The first trace is placed just
          // outside the centre boss; the last leaves a gap before the bezel.
          for (let j = 1; j <= p.channels; j++) {
            const t = 0.22 + (0.78 * j) / (p.channels + 1),
              next = t + 0.0022;
            for (const s of [-1, 1]) {
              const z = s * (cellDepth + 0.001);
              w.sheet(
                mul(normal, s),
                at(join(hub, c, t), z),
                at(join(hub, d, t), z),
                at(join(hub, d, next), z),
                at(join(hub, c, next), z),
              );
            }
          }
        },
        0,
      );
    put(
      edge + ".cap",
      "trim",
      edge,
      mid(c, d),
      "metal",
      (w) => {
        for (const s of [-1, 1]) {
          const off = s * (half + 0.004);
          w.bar(at(c, off), at(d, off), normal, 0.026, 0.013);
        }
      },
      1,
    );
    // At a distance both sides retain their structural spokes. Narrow trim,
    // joints and bolts disappear before they can flicker at sub-pixel width.
    for (const s of [-1, 1]) {
      const stem = id + (s > 0 ? ".outer" : ".inner") + String(i);
      const z = s * (half + 0.014),
        v = at(hub, z),
        tip = at(join(c, a, 0.23), z),
        width = p.spoke * (i % 3 === 0 ? 1.65 : 1);
      put(stem, "spoke", id, mid(v, tip), "hull", (w) => {
        w.bar(v, tip, normal, width, p.gauge);
      });
      put(
        stem + ".spline",
        "trim",
        stem,
        mid(v, tip),
        "metal",
        (w) => {
          const face = s * (half + 0.006);
          w.bar(at(v, face), at(join(v, tip, 0.965), face), normal, width * 0.31, 0.021);
        },
        1,
      );
      put(
        stem + ".shoe",
        "plate",
        stem,
        join(v, tip, 0.89),
        "edge",
        (w) => {
          const face = s * (half + 0.018);
          w.bar(
            at(join(v, tip, 0.845), face),
            at(join(v, tip, 0.915), face),
            normal,
            width * 0.74,
            0.035,
          );
        },
        0,
      );
    }
  }
  mounting(p, l, put, side, id);
}
