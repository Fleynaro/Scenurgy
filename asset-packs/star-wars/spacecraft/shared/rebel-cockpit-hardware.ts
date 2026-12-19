import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { add, mul, up, sub, type PanelWriter } from "./panel-writer";

/** Portable die-cast instrument tooling, not a shared dashboard. A ship owns
 * every mounting position, instrument mask, full size in metres and purpose. */
type Tool = Pick<PanelWriter<unknown, string>, "sheet" | "tube" | "ring" | "box" | "n">;
type Part = "shell" | "edge" | "trim" | "rubber" | "lens" | "lamp" | "etched";
type Kind = "panel" | "screen" | "trim" | "control" | "lamp";
export type CabinSink = (
  id: string,
  parent: string,
  kind: Kind,
  stock: Part,
  origin: Vec3,
  draw: (m: Tool) => void,
  through?: 0 | 1,
) => void;
const sides = [-1, 1] as const;

/** Local panel unit frame: x starboard, v rising slightly forward; n points
 * toward the pilot's face. Every dimension and pivot is in unscaled metres. */
export function station(c: Vec3, pitch = 0.16, yaw = 0) {
  const u: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)],
    f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const v = add(mul(up, Math.cos(pitch)), mul(f, Math.sin(pitch)));
  const n = add(mul(up, Math.sin(pitch)), mul(f, -Math.cos(pitch)));
  const at = (x: number, y: number, d = 0) => add(c, add(mul(u, x), add(mul(v, y), mul(n, d))));
  return { c, u, v, n, at };
}
export type Station = ReturnType<typeof station>;

/** A formed sheet rim is made of a rounded octagonal perimeter swept
 * through its rolled edge. The display is a separate, genuinely flat quad. */
export function glassModule(
  put: CabinSink,
  name: string,
  host: string,
  f: Station,
  w: number,
  h: number,
  quality: GalleryGeometryQuality,
  circular = false,
) {
  const { at, n, u, v } = f,
    key = "module." + name;
  const fine = quality === "ultra" || quality === "high",
    corners = fine ? 5 : 3;
  const offsets = (x: number, y: number, r: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2,
        bx = i === 0 || i === 3 ? x - r : -x + r,
        by = i < 2 ? y - r : -y + r;
      for (let j = 0; j <= corners; j++) {
        const t = a + (j * Math.PI) / (2 * corners);
        pts.push([bx + r * Math.cos(t), by + r * Math.sin(t)]);
      }
    }
    return pts;
  };
  put(key, host, "panel", "shell", f.c, (m) => {
    if (circular) {
      const r = Math.max(w, h) * 0.71;
      m.tube(at(0, 0, -0.086), at(0, 0, -0.009), r * 0.86, r, m.n(fine ? 42 : 26, 18, 8));
      return;
    }
    const outer = offsets(w / 2 + 0.026, h / 2 + 0.025, 0.024),
      inner = offsets(w / 2 - 0.001, h / 2 - 0.001, 0.009);
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length,
        a = outer[i]!,
        b = outer[j]!,
        e = inner[i]!,
        g = inner[j]!;
      const side = add(mul(u, (a[0] + b[0]) / w), mul(v, (a[1] + b[1]) / h));
      m.sheet(side, at(...a, -0.08), at(...b, -0.08), at(...b, 0), at(...a, 0));
      m.sheet(n, at(...a, 0), at(...b, 0), at(...g, 0.012), at(...e, 0.012));
    }
  });
  // Flush glass stands 2 mm proud of the rolled inner edge. The former
  // recessed glass lost real pixels in the corners at the seated view angle.
  const faceH = circular ? h : h - 0.002,
    faceW = circular ? w : w - 0.002;
  put("live.screen." + name, key, "screen", "lens", f.c, (m) =>
    m.sheet(
      n,
      at(-faceW / 2, -faceH / 2, 0.014),
      at(faceW / 2, -faceH / 2, 0.014),
      at(faceW / 2, faceH / 2, 0.014),
      at(-faceW / 2, faceH / 2, 0.014),
    ),
  );
  put(key + ".collar", key, "trim", "edge", f.c, (m) => {
    if (circular) {
      const r = Math.max(w, h) * 0.71;
      m.ring(at(0, 0, 0.008), v, u, r, r - 0.008, m.n(fine ? 48 : 30, 18, 8));
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          sz = i % 3 === 0 ? 0.008 : 0.004;
        const x = (r - 0.009) * Math.cos(a),
          y = (r - 0.009) * Math.sin(a);
        m.tube(at(x, y, 0.007), at(x, y, 0.01), sz / 2, sz / 2, 6);
      }
    } else {
      for (const x of sides)
        for (const y of sides) {
          const a = at(x * (w / 2 + 0.011), y * (h / 2 + 0.011), 0.002);
          m.tube(a, add(a, mul(n, 0.004)), 0.006, 0.005, m.n(10, 6, 4));
          if (fine) {
            const start = add(a, add(mul(n, 0.005), mul(u, -0.0028)));
            m.tube(start, add(start, mul(u, 0.0056)), 0.0008, 0.0008, 5);
          }
        }
    }
  });
}
/** Rubber skirts, stepped cast ferrules and stacked ribs all follow a
 * single pivot. Anchored content and moving content never share a range. */
export function grip(
  put: CabinSink,
  host: string,
  pivot: Vec3,
  shaft: Vec3,
  tip: Vec3,
  rad: number,
  quality: GalleryGeometryQuality,
  throttle = false,
  yoke = false,
) {
  const name = throttle ? "live.throttle" : "live.stick",
    hi = quality === "high" || quality === "ultra",
    off = (p: Vec3, x: number, y: number, z: number) => add(p, [x, y, z]);
  put("socket." + (throttle ? "throttle" : "stick"), host, "panel", "shell", pivot, (m) => {
    m.tube(off(pivot, 0, -0.045, 0), pivot, rad * 2.35, rad * 1.95, m.n(hi ? 26 : 14, 12, 6));
  });
  put(name, host, "control", "edge", pivot, (m) => {
    m.tube(pivot, shaft, rad * 0.58, rad * 0.46, m.n(hi ? 24 : 12, 10, 5));
    m.tube(shaft, tip, rad * 0.85, rad * 0.75, m.n(hi ? 24 : 12, 10, 5));
  });
  put(name + ".grip", name, "control", "rubber", pivot, (m) => {
    if (yoke) {
      for (const s of sides) {
        const a = off(tip, s * 0.122, 0, 0),
          b = off(a, 0, 0.117, -0.026);
        m.tube(tip, a, 0.022, 0.021, m.n(hi ? 16 : 10, 8, 4));
        m.tube(a, b, 0.029, 0.026, m.n(hi ? 18 : 12, 8, 4));
      }
    } else {
      const delta = sub(tip, shaft);
      m.tube(shaft, tip, rad, rad * 1.1, m.n(hi ? 24 : 14, 10, 5));
      for (let i = 0; i < (hi ? 6 : 3); i++) {
        const t = (i + 1) / (hi ? 8 : 5),
          a = add(shaft, mul(delta, t));
        m.tube(
          a,
          add(a, mul(delta, 0.044)),
          rad * (1.025 + t * 0.12),
          rad * (1.025 + t * 0.12),
          m.n(hi ? 20 : 12, 8, 4),
          false,
        );
      }
      const cap = off(tip, rad * 0.35, 0.016, -0.009);
      m.tube(tip, cap, rad * 1.08, rad * 0.88, m.n(hi ? 22 : 14, 8, 4));
    }
  });
}
/** A deep socket gives the jewel a hard dark outer lip; only the glass core
 * is addressable by the live telemetry runtime. */
export function annunciator(put: CabinSink, host: string, name: string, f: Station, r: number) {
  const { at, v, u } = f;
  put("light." + name + ".socket", host, "trim", "rubber", f.c, (m) => {
    m.tube(at(0, 0, -0.01), at(0, 0, 0.002), r * 1.45, r * 1.27, m.n(20, 12, 6));
  });
  put("live.lamp." + name, host, "lamp", "lamp", f.c, (m) => {
    m.tube(at(0, 0, 0.002), at(0, 0, 0.008), r, r * 0.85, m.n(20, 12, 6), false);
    m.ring(at(0, 0, 0.008), v, u, r * 0.85, 0, m.n(20, 12, 6));
  });
}
