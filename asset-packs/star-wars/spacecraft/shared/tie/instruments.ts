import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub, cross } from "../panel-writer";
import type { Layout, Put } from "./drawing";
import type { TieControls } from "./parameters";

export type Channel = "radar" | "target" | "systems" | "energy";
type Indicator = "damage" | "threat" | "boost";
/** Plan the pressure-pod avionics in pilot space. The sealed hull points +Z;
 * x/y/z are metres from the floor axis and y=0 is the capsule equator.
 * The enclosure's radial profile & its glass are independent of these cassettes. */
export function station(p: TieControls, l: Layout, put: Put, quality: GalleryGeometryQuality) {
  const pos = (x: number, y: number, z: number): Vec3 => [x, l.cy + y, z];
  const fine = quality === "ultra" || quality === "high";
  /** A ray-facing receiver with a clipped, return-folded case; the glass surface
   * alone owns the live texture. Side terminals swivel in toward the seated
   * pilot, leaving the central forward aperture and real canopy untouched. */
  function crt(
    channel: Channel,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    yaw: number,
    taper: number,
    profile?: "fighter" | "interceptor" | "bomber",
  ) {
    const o = pos(x, y, z),
      id = "crt." + channel;
    const u: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)],
      v: Vec3 = [0, 0.986, 0.164];
    const raw = cross(v, u),
      n = mul(raw, 1 / Math.hypot(...raw));
    const at = (a: number, b: number, c: number): Vec3 =>
      add(o, add(mul(u, a), add(mul(v, b), mul(n, c))));
    // Motive's three shells use the same dashboard architecture, but the
    // side receivers deliberately have different hinge-side silhouettes.
    const soft = [
      [-0.31, -0.5],
      [0.31, -0.5],
      [0.5, -0.32],
      [0.48, -0.07],
      [0.16, 0.47],
      [-0.16, 0.47],
      [-0.48, -0.07],
      [-0.5, -0.32],
    ] as const;
    const pursuit = [
      [-0.39, -0.5],
      [0.39, -0.5],
      [0.5, -0.41],
      [0.46, -0.18],
      [0.11, 0.5],
      [-0.06, 0.5],
      [-0.44, -0.18],
      [-0.5, -0.41],
    ] as const;
    const heavy = [
      [-0.19, -0.5],
      [0.19, -0.5],
      [0.48, 0.02],
      [0.5, 0.32],
      [0.37, 0.5],
      [-0.37, 0.5],
      [-0.5, 0.32],
      [-0.48, 0.02],
    ] as const;
    const oblong = [
      [-0.5 + taper, -0.5],
      [0.5 - taper, -0.5],
      [0.5, -0.31],
      [0.49, 0.26],
      [0.5 - taper, 0.5],
      [-0.5 + taper, 0.5],
      [-0.49, 0.26],
      [-0.5, -0.31],
    ] as const;
    const outline =
      profile === "fighter"
        ? soft
        : profile === "interceptor"
          ? pursuit
          : profile === "bomber"
            ? heavy
            : oblong;
    const corners = (k: number, d: number) =>
      outline.map(([a, b]) => at(a * width * k, b * height * k, d));
    put(
      id,
      "panel",
      "well",
      o,
      "bezel",
      (m) => {
        const rear = corners(0.78, -0.083),
          outer = corners(1, -0.012),
          lip = corners(0.975, 0);
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8,
            outward = sub(mid(outer[i]!, outer[j]!), o);
          m.sheet(outward, rear[i]!, outer[i]!, outer[j]!, rear[j]!);
          m.sheet(add(outward, n), outer[i]!, lip[i]!, lip[j]!, outer[j]!);
          m.sheet(n, o, lip[i]!, lip[j]!);
        }
      },
      1,
    );
    // Geometry is visible on the near side of the panel. Side glass follows
    // the shell rather than hiding a glowing rectangle inside a cast frame.
    // The projected UVs still span the glass's measured horizontal/vertical
    // extrema; only the peripheral picture clips to the physical contour.
    const gw = width * (0.43 - taper * 0.25),
      gh = height * 0.36;
    put(
      "live.screen." + channel + (channel === "target" ? ".round" : ""),
      "display",
      id,
      at(0, 0, 0.002),
      "joint",
      (m) => {
        if (profile) {
          const glass = corners(0.84, 0.002);
          for (let i = 1; i < glass.length - 1; i++)
            m.sheet(n, glass[0]!, glass[i]!, glass[i + 1]!);
        } else {
          m.sheet(
            n,
            at(-gw, -gh, 0.002),
            at(gw, -gh, 0.002),
            at(gw, gh, 0.002),
            at(-gw, gh, 0.002),
          );
        }
      },
      1,
    );
    put(
      id + ".retainer",
      "trim",
      id,
      o,
      "edge",
      (m) => {
        if (profile) {
          // A real cast mask with a tapered opening fronts the rectangular
          // phosphor carrier. The engine can still upload the usual live UVs.
          const outer = corners(1, 0.006);
          const inner = corners(0.82, 0.006);
          for (let i = 0; i < outer.length; i++) {
            const j = (i + 1) % outer.length;
            m.sheet(n, outer[i]!, outer[j]!, inner[j]!, inner[i]!);
          }
        } else {
          const q = [
            at(-gw, -gh, 0.005),
            at(gw, -gh, 0.005),
            at(gw, gh, 0.005),
            at(-gw, gh, 0.005),
          ];
          for (let i = 0; i < 4; i++) m.bar(q[i]!, q[(i + 1) % 4]!, n, 0.005, 0.006);
          for (const s of [-1, 1])
            for (const t of [-1, 1]) {
              const a = at(s * (gw - 0.011), t * (gh + 0.012), 0.002);
              m.tube(a, add(a, mul(n, 0.003)), 0.004, 0.003, m.n(fine ? 12 : 6, 5, 4), false);
            }
        }
      },
      0,
    );
    put(
      id + ".mount",
      "brace",
      id,
      at(0, -height * 0.4, -0.067),
      "metal",
      (m) => {
        const end = at(0, -height * 0.27, -0.074),
          base = pos(x * 0.75, -0.53, Math.min(0.5, z - 0.15));
        m.tube(base, end, 0.025, 0.02, m.n(fine ? 18 : 8, 6, 5), false);
        m.tube(
          add(end, mul(u, -width * 0.3)),
          add(end, mul(u, width * 0.3)),
          0.025,
          0.025,
          m.n(fine ? 12 : 8, 5, 4),
          false,
        );
      },
      1,
    );
  }
  /** Independent pilot annunciator. Metal stands proud of its mounting pad;
   * the lens has its own dark-at-rest slot, deliberately no permanent glowing LED. */
  function lamp(kind: Indicator, x: number, y: number, z: number) {
    const q = pos(x, y, z),
      base = add(q, [0, 0, 0.013]),
      id = "annunciator." + kind;
    put(id, "key", "well", base, "bezel", (m) => m.box(base, [0.057, 0.029, 0.048]), 1);
    put(
      "live.lamp." + kind,
      "display",
      id,
      q,
      "joint",
      (m) => {
        m.beam(
          add(q, [0, 0, -0.013]),
          q,
          [0.021, 0, 0],
          [0, 0.008, 0],
          [0.024, 0, 0],
          [0, 0.01, 0],
        );
      },
      1,
    );
  }
  /** Bearings, twin gripped control horns and their physical reach are fitted to
   * the original chair/hand datums. One rigid group rotates about the shaft nose;
   * texturing the grips with periodic grooves doesn't animate each groove separately. */
  function yoke(profile: "patrol" | "pursuit" | "carrier") {
    const hub = pos(0, -0.235, p.yokeReach),
      span = profile === "carrier" ? 0.085 : profile === "pursuit" ? 0.05 : 0.07;
    put(
      "live.stick",
      "yoke",
      "column",
      hub,
      "metal",
      (m) => {
        m.tube(
          add(hub, [0, 0, 0.006]),
          add(hub, [0, 0, -0.06]),
          0.074,
          0.052,
          m.n(fine ? 32 : 16, 12, 8),
        );
        for (const side of [-1, 1]) {
          const grip = l.grip(side),
            heel = add(grip, [0, -0.105, 0]),
            kn = add(hub, [side * 0.11, -span, -0.025]);
          m.tube(hub, kn, 0.04, 0.031, m.n(fine ? 14 : 9, 6, 5), false);
          m.tube(kn, heel, 0.031, 0.023, m.n(fine ? 14 : 9, 6, 5), false);
        }
      },
      1,
    );
    for (const side of [-1, 1]) {
      const grip = l.grip(side),
        stem = "live.stick." + (side < 0 ? "leftGrip" : "rightGrip");
      const lo = add(grip, [0, -0.105, 0]),
        top = add(grip, [0, 0.089, 0.009]);
      put(
        stem,
        "grip",
        "live.stick",
        grip,
        "pad",
        (m) => {
          m.tube(lo, add(grip, [0, -0.067, 0.002]), 0.03, 0.032, m.n(fine ? 24 : 12, 10, 6));
          m.tube(add(grip, [0, -0.067, 0.002]), top, 0.032, 0.024, m.n(fine ? 24 : 12, 10, 6));
        },
        1,
      );
      put(
        stem + ".rings",
        "trim",
        stem,
        grip,
        "joint",
        (m) => {
          for (let i = 0; i < (fine ? 9 : 3); i++) {
            const t = i / (fine ? 8 : 2),
              c = add(grip, [0, -0.063 + 0.125 * t, 0.002 + 0.006 * t]);
            m.tube(
              c,
              add(c, [0, 0.004, 0]),
              0.033 - 0.006 * t,
              0.033 - 0.006 * t,
              fine ? 16 : 8,
              false,
            );
          }
        },
        0,
      );
      put(
        stem + ".cap",
        "key",
        stem,
        top,
        "hot",
        (m) => m.tube(top, add(top, [0, 0.012, 0.003]), 0.026, 0.018, 16),
        1,
      );
    }
  }
  /** Port throttle quadrant; its movable head occupies the terminus of curved
   * lever arms, so the static rail has a real, visible open travel slot. */
  function throttle(x: number, z: number, double: boolean) {
    const root = pos(x, -0.29, z),
      neck = add(root, [0, 0.091, 0.022]),
      grip = add(root, [0, 0.13, 0.063]);
    const ww = double ? 0.106 : 0.079;
    put(
      "throttle.quadrant",
      "panel",
      "portBank",
      root,
      "bezel",
      (m) => {
        for (const s of [-1, 1])
          m.box(
            add(root, [s * (double ? 0.055 : 0.035), -0.009, 0.012]),
            [0.022, 0.03, 0.175],
            -0.08,
          );
      },
      1,
    );
    put(
      "live.throttle",
      "yoke",
      "throttle.quadrant",
      root,
      "metal",
      (m) => {
        for (const side of double ? [-1, 1] : [0]) {
          const dx = side * 0.024;
          m.tube(
            add(root, [dx, 0, 0]),
            add(neck, [dx, 0, 0]),
            0.011,
            0.011,
            m.n(fine ? 14 : 9, 6, 5),
            false,
          );
          m.tube(
            add(neck, [dx, 0, 0]),
            add(grip, [dx, 0, 0]),
            0.011,
            0.014,
            m.n(fine ? 14 : 9, 6, 5),
            false,
          );
        }
      },
      1,
    );
    put(
      "live.throttle.grip",
      "grip",
      "live.throttle",
      grip,
      "pad",
      (m) => {
        m.tube(
          add(grip, [-ww / 2, 0, 0]),
          add(grip, [ww / 2, 0, 0]),
          0.024,
          0.024,
          m.n(fine ? 18 : 10, 8, 6),
          false,
        );
        for (const s of [-1, 1])
          m.tube(
            add(grip, [(ww / 2) * s, 0, 0]),
            add(grip, [(ww / 2 + 0.004) * s, 0, 0]),
            0.026,
            0.02,
            18,
          );
      },
      1,
    );
  }
  /** Stamped avionics access covers and a conduit routed along the outer edges of the
   * side shelves. Their turned collars & captive screw heads are stock, not fake input buttons. */
  function rack(side: number, count: number, piping: boolean) {
    const x = side * (p.seatWidth / 2 + 0.196),
      sy = l.floor + p.console + 0.024;
    for (let i = 0; i < count; i++) {
      const z = -0.21 + (i * 0.49) / count,
        q: Vec3 = [x, sy + 0.095 * (z - 0.14), z],
        id = (side < 0 ? "port" : "starboard") + ".service" + i;
      put(
        id,
        "plate",
        side < 0 ? "portBank" : "starboardBank",
        q,
        "lining",
        (m) => {
          m.box(q, [0.125, 0.012, 0.4 / count], -0.095);
          for (let j = 0; j < (fine ? 4 : 1); j++)
            m.box(add(q, [-0.035 + j * 0.023, 0.009, 0.005]), [0.008, 0.005, 0.24 / count], -0.095);
        },
        0,
      );
      put(
        id + ".fasteners",
        "bolt",
        id,
        q,
        "conductor",
        (m) => {
          for (const s of [-1, 1]) {
            const a = add(q, [s * 0.051, 0.01, 0.12 / count]);
            m.tube(a, add(a, [0, 0.002, 0]), 0.006, 0.005, fine ? 12 : 5, false);
          }
        },
        0,
      );
    }
    if (!piping) return;
    for (let j = 0; j < 2; j++) {
      const a: Vec3 = [x + side * (0.071 + j * 0.042), sy + 0.01, -0.23];
      const b = add(a, [0, 0.057, 0.61]),
        c = add(b, [0, 0.07, 0.07]);
      put(
        (side < 0 ? "port" : "starboard") + ".serviceHarness" + j,
        "trim",
        side < 0 ? "portBank" : "starboardBank",
        a,
        "joint",
        (m) => {
          m.tube(a, b, 0.012, 0.012, fine ? 12 : 7, false);
          m.tube(b, c, 0.012, 0.012, fine ? 12 : 7, false);
          for (let i = 0; i < (fine ? 5 : 2); i++) {
            const q = add(a, mul(sub(b, a), i / 5));
            m.tube(q, add(q, [0, 0.0007, 0.008]), 0.016, 0.016, fine ? 12 : 6, false);
          }
        },
        0,
      );
    }
  }
  return { crt, lamp, yoke, throttle, rack };
}
