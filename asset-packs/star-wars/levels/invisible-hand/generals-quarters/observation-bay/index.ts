import type { AttachmentPort, LocalPose } from "@scenurgy/asset-sdk";
import { composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { key, local, type Paint, type Role } from "../identity";
import { mix, type QuartersPlan } from "../plan";
import type { Shell } from "../stock";

/** The bay is defined by two complete mountain-shaped sections. Its aperture
 * is NOT made by painting over a solid wall: the pane occupies the actual
 * unfilled centre of a partition between sill, brow and two jambs. */
export interface Rib {
  readonly at: Vec3;
  readonly offset: Vec3;
  readonly tangent: number;
}
const leftNormal = (yaw: number): Vec3 => [-Math.sin(yaw), 0, Math.cos(yaw)];
const shift = (p: Vec3, n: Vec3, d: number): Vec3 => [
  p[0] + n[0] * d,
  p[1] + n[1] * d,
  p[2] + n[2] * d,
];
/** @param plan - Shared chord layout.
 * @returns A complete opening section per chord endpoint. A homothetic
 * expansion about the spring keeps window and mullion sides planar. The
 * straight sides keep that exact offset all the way aft. Tapering a side
 * to zero rake would twist the pane along its triangulation diagonal. */
export function bayStations(plan: QuartersPlan): Rib[] {
  const { walk, c } = plan;
  return walk.map((at, i) => {
    const a = walk[i - 1] ?? at,
      b = walk[i + 1] ?? at;
    const tangent = Math.atan2(b[2] - a[2], b[0] - a[0]);
    const along = at[2] - c.shoulder;
    const gain = c.rake / c.halfWidth;
    return { at, tangent, offset: [at[0] * gain, 0, Math.max(0, along) * gain] };
  });
}
/** Seam witness includes the actual inclined head as well as the lower
 * frame. An identical sill position alone cannot certify the joint. */
export interface BayPort extends AttachmentPort {
  readonly lower: Vec3;
  readonly head: Vec3;
  readonly crown: Vec3;
  readonly depth: number;
}
/** @param k - Slot writer. @param id - Wall or bay owner. @param r - Actual
 * profile at the junction. @param origin - Parent datum in room space.
 * @param exit - Select forward or backward tangent. Store all four changes
 * in slope in part-local coordinates, even for a high bulkhead origin. */
export function seam(k: Shell, id: string, r: Rib, origin: Vec3, exit: boolean): BayPort {
  const yaw = r.tangent + (exit ? 0 : Math.PI);
  const p: Vec3 = [r.at[0] - origin[0], r.at[1] - origin[1], r.at[2] - origin[2]];
  const port: BayPort = {
    id: local(id + (exit ? ".out" : ".in")),
    part: local(id),
    version: 1,
    tolerance: 0.0001,
    contract: key("seam"),
    required: true,
    pose: { position: p, rotation: [0, -Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
    lower: [p[0], p[1] + k.c.sill, p[2]],
    head: [p[0] + r.offset[0], p[1] + k.c.height - k.c.cowl, p[2] + r.offset[2]],
    crown: [p[0], p[1] + k.c.height, p[2]],
    depth: k.c.stile,
  };
  k.attachments.push(port);
  return port;
}
/** @param a - One side of a measured seam. @param b - Adjacent plate.
 * @returns Only if both the bottom and upper edge close and the local
 * horizontal normals oppose each other. Caller supplies real parent poses. */
export function verifyBayJoin(
  a: { port: BayPort; pose: LocalPose },
  b: { port: BayPort; pose: LocalPose },
) {
  const x = composePoses(a.pose, a.port.pose),
    y = composePoses(b.pose, b.port.pose);
  const tol = Math.min(a.port.tolerance, b.port.tolerance);
  const dist = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const h = (s: typeof a, landmark: "lower" | "head" | "crown") =>
    composePoses(s.pose, { position: s.port[landmark], rotation: [0, 0, 0, 1] }).position;
  if (
    a.port.contract !== b.port.contract ||
    a.port.contract !== key("seam") ||
    a.port.version !== b.port.version ||
    !(
      dist(x.position, y.position) <= tol &&
      dist(h(a, "lower"), h(b, "lower")) <= tol &&
      dist(h(a, "head"), h(b, "head")) <= tol &&
      dist(h(a, "crown"), h(b, "crown")) <= tol &&
      Math.abs(a.port.depth - b.port.depth) <= tol &&
      dist(rotateVector([1, 0, 0], x.rotation), rotateVector([-1, 0, 0], y.rotation)) < 1e-6
    )
  )
    throw RangeError("Incompatible observation bay seam");
}
type Chart = (u: number, y: number, d?: number) => Vec3;
/** @param k - One construction. @param id - Occurrence. @param a -
 * Counterclockwise start in XZ. @param b - Other endpoint.
 * @returns Its two real seam frames plus a probe through the glazing. */
export function appendObservationBay(k: Shell, id: string, a: Rib, b: Rib) {
  const { c, lod } = k,
    origin = mix(a.at, b.at, 0.5);
  k.scope(id, "bay", origin);
  const yaw = Math.atan2(b.at[2] - a.at[2], b.at[0] - a.at[0]),
    inside = leftNormal(yaw);
  const width = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]);
  const head = c.height - c.cowl,
    sill = c.sill;
  const map: Chart = (u, y, d = 0) => {
    const p = mix(a.at, b.at, u),
      step = mix(a.offset, b.offset, u);
    const t = y < sill ? 0 : y > head ? (c.height - y) / c.cowl : (y - sill) / (head - sill);
    return [p[0] + step[0] * t + inside[0] * d, y, p[2] + step[2] * t + inside[2] * d];
  };
  // This invariant, four-band contact chart includes the transparent plate.
  // Non-structural decorative gaskets do not change canonical collision bytes.
  const panel = (
    name: string,
    role: Role,
    paint: Paint,
    u: number,
    v: number,
    y: number,
    Y: number,
    d = 0,
    solid = false,
  ) => {
    k.face(
      name,
      role,
      paint,
      map(u, y, d),
      map(v, y, d),
      map(v, Y, d),
      map(u, Y, d),
      solid,
      inside,
    );
  };
  const lip = Math.min(0.18, (c.stile * 0.7 + 0.13) / width);
  const low = sill + 0.18,
    high = head - 0.2;
  panel("foot", "sill", "iron", 0, 1, 0, sill, 0, true);
  panel("lip", "frame", "pewter", 0, 1, sill, low, 0, true);
  panel("head", "frame", "inset", 0, 1, high, head, 0, true);
  panel("jamb.left", "jamb", "inset", 0, lip, low, high, 0, true);
  panel("jamb.right", "jamb", "inset", 1 - lip, 1, low, high, 0, true);
  panel("pane", "glass", "smoke", lip, 1 - lip, low, high, 0, true);
  panel("brow", "cowl", "shade", 0, 1, head, c.height, 0, true);
  // Recessed glazing: four gasket reveals and a bevel. The internal aperture
  // stays on the structural chart at every LOD. Only the lip detail changes.
  const loop = (x: number, lo: number, hi: number, d: number) =>
    [map(x, lo, d), map(1 - x, lo, d), map(1 - x, hi, d), map(x, hi, d)] as const;
  const band = (
    name: string,
    paint: Paint,
    f: ReturnType<typeof loop>,
    g: ReturnType<typeof loop>,
  ) => {
    for (const i of [0, 1, 2, 3] as const) {
      const j = (i + 1) % 4;
      const B = f[j],
        C = g[j];
      if (!B || !C) throw RangeError("Unclosed gasket");
      k.face(name + "." + String(i), "gasket", paint, f[i], B, C, g[i], false, inside);
    }
  };
  const edge = loop(lip, low, high, 0),
    rise = loop(lip - 0.025 / width, low - 0.026, high + 0.026, c.reveal);
  band("return", "seal", edge, rise);
  if (lod !== 2) {
    band("bead", "pewter", rise, loop(lip - 0.125 / width, low - 0.122, high + 0.12, 0.009));
    const rail = (d: number, y: number) => [map(0, y, d), map(1, y, d)] as const;
    const [l, r] = rail(0.015, sill),
      [L, R] = rail(0.37, sill - 0.075);
    k.face("runner.shelf", "belt", "pewter", l, r, R, L, false, [0, 1, 0]);
    k.face(
      "runner.apron",
      "belt",
      "iron",
      L,
      R,
      map(1, 0.04, 0.19),
      map(0, 0.04, 0.19),
      false,
      inside,
    );
    for (let i = 0; i < c.cassettes; i++) {
      const u = (i + 0.046) / c.cassettes,
        v = (i + 0.954) / c.cassettes;
      const tag = "cowl." + String(i);
      panel(tag, "panel", "shell", u, v, head + 0.2, c.height - 0.16, 0.018);
      if (lod === 0) {
        panel(tag + ".lower", "belt", "ink", u, v, head + 0.18, head + 0.22, 0.023);
        panel(
          tag + ".tab",
          "insert",
          "inset",
          u + (v - u) * 0.32,
          u + (v - u) * 0.68,
          head + 0.28,
          head + 0.32,
          0.027,
        );
      }
    }
  }
  const lights = c.railLights;
  for (let j = 0; j < lights; j++) {
    const u = (j + 0.037) / lights,
      v = (j + 0.963) / lights,
      label = "runner." + String(j);
    panel(label, "lamp", "warm", u, v, sill - 0.205, sill - 0.153, lod === 2 ? 0.018 : 0.369);
    if (!lod) panel(label + ".line", "belt", "seal", v - 0.014, v, sill - 0.54, sill - 0.25, 0.353);
  }
  // A high amber service lamp sits in a louvred cowl above each straight
  // side pane. Bow lights remain unobstructed in the centre of the view.
  if (a.at[2] <= c.shoulder && b.at[2] <= c.shoulder && lod !== 2) {
    for (let j = 0; j < 3; j++) {
      const u = 0.5 + (j - 1) * 0.12;
      panel(
        "service." + String(j),
        "lamp",
        "ember",
        u - 0.036,
        u + 0.036,
        head + 0.38,
        head + 0.52,
        0.09,
      );
      if (!lod)
        for (let t = 0; t < 4; t++) {
          const q = u + (t - 1.5) * 0.02;
          panel(
            "vent." + String(j) + "." + String(t),
            "vent",
            "ink",
            q - 0.007,
            q + 0.007,
            head + 0.55,
            head + 1.16,
            0.076,
          );
        }
    }
  }
  const pose: LocalPose = { position: origin, rotation: [0, 0, 0, 1] };
  return {
    id,
    pose,
    entry: seam(k, id, a, origin, false),
    exit: seam(k, id, b, origin, true),
    sample: map(0.5, (low + high) / 2),
    inside,
  };
}
/** @param k - Active shell. @param id - Station address. @param r - Window
 * edge. Emit one shared inclined stanchion per station, never one per side.
 * The lens has a real rounded end rather than a stretched emissive box. */
export function appendMullion(k: Shell, id: string, r: Rib) {
  const { c, lod } = k,
    high = c.height - c.cowl,
    w = c.stile;
  k.scope(id, "stanchion", r.at);
  const yaw = r.tangent,
    side: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)],
    n = leftNormal(yaw);
  const at = (y: number, d: number, x = 0) => {
    const s = (y - c.sill) / (high - c.sill);
    const p: Vec3 = [r.at[0] + r.offset[0] * s, y, r.at[2] + r.offset[2] * s];
    return shift(shift(p, n, d), side, x);
  };
  const spine = (
    name: string,
    paint: Paint,
    z: number,
    x: number,
    width: number,
    depth: number,
  ) => {
    k.box(
      name,
      "brace",
      paint,
      at((c.sill + high) / 2, z, x),
      [width, high - c.sill, depth],
      yaw,
      false,
      r.offset,
    );
  };
  spine("spine", "iron", 0.15, 0, w, 0.47);
  if (lod !== 2) {
    spine("collar", "ink", 0.396, 0, w * 0.75, 0.06);
    for (const s of [-1, 1])
      spine("rib." + String(s), "pewter", 0.334, s * w * 0.412, w * 0.09, 0.16);
  }
  // Flaring shoes continue from the exact endpoints of the slanted spine.
  const atFoot: Vec3 = [r.at[0], c.sill / 2, r.at[2]];
  k.box("foot", "shoe", "iron", shift(atFoot, n, 0.29), [w * 1.16, c.sill, 0.72], yaw);
  const crown = at(high, 0.225);
  k.box("cap", "ferrule", "iron", [crown[0], high + 0.23, crown[2]], [w * 1.05, 0.46, 0.57], yaw);
  const radius = w * 0.137,
    y0 = c.sill + 0.32,
    y1 = high - 0.34,
    d = lod === 2 ? 0.393 : 0.437;
  k.face(
    "lens",
    "lamp",
    "warm",
    at(y0, d, -radius),
    at(y0, d, radius),
    at(y1, d, radius),
    at(y1, d, -radius),
    false,
    n,
  );
  if (lod !== 2) {
    const steps = lod === 0 ? 8 : 4;
    for (const sign of [-1, 1]) {
      const y = sign === 1 ? y1 : y0;
      const rim = (i: number) =>
        at(
          y + sign * Math.sin((Math.PI * i) / steps) * radius,
          d,
          Math.cos((Math.PI * i) / steps) * radius,
        );
      for (let i = 0; i < steps; i++)
        k.face("lens", "lamp", "warm", at(y, d), rim(i), rim(i + 1), undefined, false, n);
    }
  }
}
