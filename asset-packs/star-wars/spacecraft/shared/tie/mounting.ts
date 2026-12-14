import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, tau, up } from "../panel-writer";
import type { Layout, Put } from "./drawing";
import type { TieControls } from "./parameters";

/** Both TIEs bolt their different collector geometries onto this common hub. */
export function mounting(
  p: TieControls,
  l: Layout,
  put: Put,
  side: number,
  id: string,
  origin: Vec3 = l.pod,
) {
  const cx = origin[0] + (side * p.span) / 2,
    hub: Vec3 = [cx, origin[1], origin[2]],
    normal = mul(across, side),
    cellDepth = 0.18 * p.gauge;
  const at = (v: Vec3, d: number) => add(v, mul(normal, d));
  // Concentric flanges seat against the panel, then taper out to an octagonal
  // service boss. The two faces share no coplanar triangles.
  for (const s of [-1, 1]) {
    const key = id + (s > 0 ? ".cap" : ".mount"),
      v = (d: number) => at(hub, s * d),
      r = p.hub;
    put(key, "hub", id, hub, "edge", (w) => {
      w.tube(v(cellDepth), v(0.16), r, r * 0.91, 12, false);
    });
    put(key + ".flange", "collar", key, v(0.17), "metal", (w) => {
      w.tube(v(0.16), v(0.2), r * 0.93, r * 0.8, 12);
    });
    put(key + ".insert", "hub", key, v(0.21), "hull", (w) => {
      w.tube(v(0.2), v(0.248), r * 0.63, r * 0.56, 12);
    });
    put(
      key + ".seal",
      "socket",
      key,
      v(0.25),
      "joint",
      (w) => {
        w.tube(v(0.248), v(0.259), r * 0.4, r * 0.39, 12);
      },
      1,
    );
    put(
      key + ".disk",
      "hub",
      key,
      v(0.27),
      "edge",
      (w) => {
        w.tube(v(0.259), v(0.278), r * 0.3, r * 0.23, 12);
      },
      1,
    );
    for (let i = 0; i < p.lugs; i++) {
      const angle = (tau * i) / p.lugs,
        dir: Vec3 = [0, Math.sin(angle), Math.cos(angle)],
        lug = add(v(0.158), mul(dir, r * 0.79));
      const pad = key + ".lug" + String(i);
      put(
        pad,
        "plate",
        key,
        lug,
        "hull",
        (w) => {
          w.bar(add(lug, mul(dir, -0.14 * r)), add(lug, mul(dir, 0.2 * r)), normal, 0.098, 0.146);
        },
        1,
      );
      put(
        pad + ".stud",
        "bolt",
        pad,
        lug,
        "joint",
        (w) => {
          w.tube(at(lug, s * 0.073), at(lug, s * 0.095), 0.028, 0.024, 6);
        },
        0,
      );
    }
  }
  pylon(p, l, put, side, id, origin);
}
/** Tapered shoulders wrap the cylinder but stop before reaching the cabin.
 * Two wide fins carry the silhouette; narrow inner rails are a closer LOD.
 * @param id - Independent left or right array. */
function pylon(
  p: TieControls,
  l: Layout,
  put: Put,
  side: number,
  id: string,
  origin: Vec3 = l.pod,
) {
  const x = (value: number, y = 0, z = 0): Vec3 => [
    origin[0] + side * value,
    origin[1] + y,
    origin[2] + z,
  ];
  const start = p.radius - 0.035,
    end = p.span / 2 - 0.18,
    length = end - start,
    root = id + ".spar",
    r = p.spar;
  const shoulder = start + 0.65 * length;
  put(root, "pylon", "pod", x((start + end) / 2), "edge", (w) => {
    w.tube(x(start), x(end), r * 1.44, r, w.n(24, 16, 8));
  });
  for (const [i, t] of [0.61, 0.84, 0.98].entries()) {
    const o = start + t * length;
    put(
      root + ".collar" + String(i),
      "collar",
      root,
      x(o),
      "metal",
      (w) => {
        w.tube(x(o - 0.058), x(o + 0.058), r * 1.36, r * 1.36, w.n(24, 16, 8));
      },
      i === 1 ? 1 : 2,
    );
  }
  for (const s of [-1, 1]) {
    const label = root + (s < 0 ? ".lower" : ".upper"),
      y = (s * p.flare) / 4;
    put(label, "brace", root, x(start, y), "hull", (w) => {
      w.beam(
        x(start - 0.015, y),
        x(shoulder, s * r * 0.45),
        mul(up, p.flare / 4),
        mul(front, r * 0.66),
        mul(up, r * 0.69),
        mul(front, r * 0.41),
      );
    });
    put(
      label + ".edge",
      "trim",
      label,
      x(start, y),
      "edge",
      (w) => {
        w.beam(
          x(start - 0.015, 1.92 * y),
          x(shoulder, s * r * 1.09),
          mul(up, 0.036),
          mul(front, r * 0.74),
          mul(up, 0.025),
          mul(front, r * 0.48),
        );
      },
      1,
    );
    for (let j = 0; j < 4; j++) {
      const t = 0.16 + 0.095 * j,
        u = start + t * (shoulder - start);
      const top = 1.92 * y * (1 - t) + s * r * 1.09 * t;
      const patch = label + ".lug" + String(j);
      put(
        patch,
        "plate",
        label,
        x(u, top),
        "metal",
        (w) => {
          w.box(x(u, top), [0.036, 0.088, r * 1.58]);
        },
        0,
      );
    }
    const cheek = root + (s < 0 ? ".aft" : ".fore");
    put(cheek, "plate", root, x(start, 0, s * r), "hull", (w) => {
      w.beam(
        x(start - 0.013, 0, s * r * 1.12),
        x(shoulder, 0, s * r),
        mul(up, 0.172),
        mul(front, 0.081),
        mul(up, 0.071),
        mul(front, 0.056),
      );
    });
    put(
      cheek + ".plate",
      "trim",
      cheek,
      x(start, 0, s * r),
      "metal",
      (w) => {
        w.beam(
          x(start + 0.01, 0, s * (r * 1.12 + 0.08)),
          x(shoulder - 0.04, 0, s * (r + 0.06)),
          mul(up, 0.036),
          mul(front, 0.013),
        );
      },
      1,
    );
  }
}
