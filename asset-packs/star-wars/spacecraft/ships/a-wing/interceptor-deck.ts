import type { Vec3 } from "@scenurgy/contracts";
import { add, mul, mid } from "../../shared/sheet-metal";
import { box, rod, loft, type Frame, type Put } from "./drawing";
import { controlPlates } from "./control-plates";
import type { ArrowControls } from "./parameters";

/** The sightline, hoods and trim are bespoke to the little RZ-1. All dimensions
 * below are nominal metres relative to the keel. The pilot looks along +Z;
 * a positive rake on the bank therefore faces both aft and slightly upward.
 * Do not displace the physical cushion, canopy, hinge or optic envelopes. */
export function interceptorDeck(p: ArrowControls, f: Frame, put: Put, quality: number) {
  const { at } = f,
    rake = 0.26,
    c = Math.cos(rake),
    s = Math.sin(rake);
  // a,b are the pilot's screen right and up. h is the stand-off toward the eye.
  const face = (a: number, b: number, h: number): Vec3 =>
    at(-a, 0.384 + b * c + h * s, 0.625 + b * s - h * c);
  const out: Vec3 = [0, s, -c],
    right: Vec3 = [1, 0, 0],
    up: Vec3 = [0, c, s];
  /** A folded die casting with a finite, stepped rim instead of stacked coplanar cards. */
  function casting(
    id: string,
    parent: string,
    width: number,
    crown: number,
    low: number,
    high: number,
    x: number,
    depth: number,
    front: number,
    coat: "dark" | "panel" | "steel" | "black" | "casing",
  ) {
    const contour = (h: number, d: number) => [
      face(x - width / 2 + d, low + d, h),
      face(x + width / 2 - d, low + d, h),
      face(x + crown / 2 - d, high - d, h),
      face(x - crown / 2 + d, high - d, h),
    ];
    put(
      id,
      "panelBox",
      parent,
      face(x, (low + high) / 2, front - depth / 2),
      coat,
      (m) => {
        loft(m, contour(front - depth, 0), contour(front, 0.008));
      },
      1,
    );
  }
  casting("console", "tub", 0.886, 0.707, -0.16, 0.104, 0, 0.148, 0.002, "casing");
  casting("console.service", "console", 0.846, 0.681, -0.147, 0.084, 0, 0.019, 0.016, "casing");
  // Target hood has shoulders tapering from 32 to 18 cm. Like the reference it
  // is above and left of centre, not another member of a repeated gauge grid.
  casting("console.target.boot", "console", 0.341, 0.197, 0.082, 0.246, -0.075, 0.1, 0.021, "dark");
  casting(
    "console.target.mask",
    "console.target.boot",
    0.319,
    0.18,
    0.091,
    0.234,
    -0.075,
    0.01,
    0.03,
    "steel",
  );
  casting(
    "console.target.inset",
    "console.target.mask",
    0.306,
    0.167,
    0.095,
    0.229,
    -0.075,
    0.008,
    0.036,
    "black",
  );
  /** Runtime paints only these two-triangle rectangles, never the casting,
   * bezel or screws sharing the material batch. */
  function screen(
    channel: string,
    parent: string,
    x: number,
    y: number,
    w: number,
    h: number,
    z: number,
  ) {
    const ctr = face(x, y, z);
    put(
      "live.screen." + channel,
      "screen",
      parent,
      ctr,
      "black",
      (m) => {
        m.sheet(
          out,
          face(x - w / 2, y - h / 2, z),
          face(x + w / 2, y - h / 2, z),
          face(x + w / 2, y + h / 2, z),
          face(x - w / 2, y + h / 2, z),
        );
      },
      1,
    );
  }
  screen("target", "console.target.inset", -0.075, 0.157, 0.187, 0.097, 0.038);
  /** Spun brass retaining rim, recessed glass and a stationary printed scale.
   * The attached display is rectangular inside a circular bezel, with dark
   * corner-free glass visible between the active phosphor and its outer ring. */
  function pod(
    id: string,
    x: number,
    y: number,
    r: number,
    parent: string,
    channel: string,
    stand: number,
  ) {
    const base = face(x, y, 0.006),
      shoulder = face(x, y, stand - 0.012),
      lip = face(x, y, stand);
    put(
      id,
      "bezel",
      parent,
      base,
      "dark",
      (m) => {
        const n = m.n(Math.max(24, quality), 16, 8);
        m.tube(base, shoulder, r * 0.79, r, n, false);
        m.tube(shoulder, lip, r, r * 0.94, n, false);
        m.ring(lip, mul(right, -1), up, r * 0.94, r * 0.82, n);
      },
      1,
    );
    put(
      id + ".liner",
      "dial",
      id,
      lip,
      "black",
      (m) => m.tube(shoulder, face(x, y, stand - 0.002), r * 0.86, r * 0.86, m.n(quality, 16, 8)),
      1,
    );
    put(
      id + ".collar",
      "rim",
      id,
      lip,
      "steel",
      (m) => {
        m.ring(
          face(x, y, stand + 0.0006),
          mul(right, -1),
          up,
          r * 0.93,
          r * 0.9,
          m.n(quality, 16, 8),
        );
      },
      0,
    );
    put(
      id + ".index",
      "gauge",
      id,
      lip,
      "legend",
      (m) => {
        const n = 19;
        for (let j = 0; j < n; j++) {
          const a = (0.82 + (j / (n - 1)) * 1.32) * Math.PI;
          const r1 = r * (j % 3 === 0 ? 0.73 : 0.8),
            r2 = r * 0.85,
            w = 0.0012;
          const uv = (rad: number, d: number) =>
            face(
              x + rad * Math.cos(a) - d * Math.sin(a),
              y + rad * Math.sin(a) + d * Math.cos(a),
              stand - 0.0005,
            );
          m.sheet(out, uv(r1, -w), uv(r2, -w), uv(r2, w), uv(r1, w));
        }
      },
      0,
    );
    screen(channel, id, x, y, r * 1.12, r * 1.05, stand + 0.0002);
  }
  // Separate forward looking contact scope on a short port support. A-wing
  // power and own-ship status occupy the two lower dials, leaving the skyline
  // open to starboard instead of spanning the windscreen with a full HUD.
  rod(
    put,
    "scope.arm",
    "brace",
    "console",
    "steel",
    face(-0.335, 0.05, -0.005),
    face(-0.346, 0.142, 0.004),
    0.021,
    1,
  );
  pod("scope.head", -0.347, 0.139, 0.08, "scope.arm", "radar", 0.052);
  pod("engine.dial", -0.272, -0.028, 0.105, "console.service", "energy", 0.037);
  pod("systems.dial", 0.263, -0.019, 0.096, "console.service", "systems", 0.034);
  const labels = [
    ["boost", -0.083],
    ["threat", 0.031],
    ["damage", 0.145],
  ] as const;
  for (const [id, x] of labels) {
    const ctr = face(x, 0.04, 0.031),
      socket = id + ".socket";
    box(
      put,
      socket,
      "bezel",
      "console.service",
      "black",
      face(x, 0.04, 0.023),
      [0.085, 0.052, 0.023],
      1,
      rake,
    );
    box(
      put,
      "live.lamp." + id,
      "led",
      socket,
      id === "boost" ? "cyan" : "amber",
      ctr,
      [0.064, 0.024, 0.011],
      1,
      rake,
    );
    for (const d of [-1, 1])
      box(
        put,
        socket + ".lip" + (d < 0 ? "L" : "R"),
        "frame",
        socket,
        "steel",
        face(x + d * 0.038, 0.04, 0.032),
        [0.004, 0.044, 0.008],
        0,
        rake,
      );
  }
  // Captive slotted screws around the removable avionics tray and separate
  // cable gland; small items drop at Mid rather than making more draw calls.
  for (const [i, [x, y]] of (
    [
      [-0.337, 0.068],
      [0.338, 0.068],
      [-0.39, -0.116],
      [0.383, -0.115],
      [-0.196, 0.105],
      [0.046, 0.106],
      [-0.139, 0.205],
      [-0.012, 0.205],
    ] as const
  ).entries()) {
    const id = "console.captive" + i,
      z = i >= 4 ? 0.043 : 0.02;
    rod(put, id, "bolt", "console", "trim", face(x, y, z), face(x, y, z + 0.0032), 0.0062, 0);
    box(
      put,
      id + ".slot",
      "line",
      id,
      "dark",
      face(x, y, z + 0.004),
      [0.007, 0.0016, 0.001],
      0,
      rake,
    );
  }
  controlPlates(put, f, face, out, rake);
  put(
    "console.airgap",
    "vent",
    "console.service",
    face(0.015, -0.129, 0.024),
    "black",
    (m) => {
      for (let i = 0; i < 5; i++)
        m.box(face(-0.12 + i * 0.064, -0.127, 0.023), [0.041, 0.008, 0.01], rake);
    },
    1,
  );
  for (const side of [-1, 1]) {
    const star = side < 0,
      root = star ? "live.stick" : "live.throttle",
      rail = star ? "starboard.console" : "port.console";
    const x = (side * p.grips) / 1290,
      base = at(x, 0.22, 0.128),
      stem = at(x, 0.293, 0.123),
      head = at(x, 0.352, 0.091);
    box(
      put,
      rail + ".bearing",
      "bezel",
      rail,
      "dark",
      add(base, [0, -0.007, 0]),
      [0.126, 0.025, 0.13],
      1,
    );
    // Keep the pivot of the whole cluster at the lower end; do not address
    // the centre of each different coloured moving piece as a separate pivot.
    put(
      root,
      "lever",
      rail,
      base,
      "steel",
      (m) => m.tube(base, stem, 0.024, 0.016, m.n(20, 12, 6)),
      1,
    );
    put(
      root + ".grip",
      "grip",
      root,
      mid(stem, head),
      "black",
      (m) => {
        m.tube(stem, head, 0.027, star ? 0.03 : 0.038, m.n(quality, 14, 7));
        if (!star)
          m.tube(
            add(head, [-0.027, 0, 0]),
            add(head, [0.027, 0, 0]),
            0.031,
            0.031,
            m.n(quality, 14, 7),
          );
      },
      1,
    );
    // Knurl rings are molded geometry, not painted lights. Material colour
    // remains dark while the normal highlights change with the pilot's input.
    put(
      root + ".boot",
      "sill",
      root,
      base,
      "dark",
      (m) => {
        for (let i = 0; i < 4; i++) {
          const y = 0.004 + i * 0.008,
            r = 0.041 - i * 0.005;
          m.tube(
            add(base, [0, y, 0]),
            add(base, [0, y + 0.004, 0]),
            r,
            r - 0.002,
            m.n(quality, 12, 7),
          );
        }
      },
      0,
    );
    put(
      root + ".thumb",
      "switch",
      root,
      head,
      star ? "band" : "dark",
      (m) =>
        m.tube(add(head, [0, -0.003, 0]), add(head, [0, 0.012, 0]), 0.012, 0.009, m.n(16, 10, 6)),
      1,
    );
    const loom = rail + ".loom";
    put(
      loom,
      "rail",
      rail,
      at(side * 0.435, 0.23, 0.09),
      "black",
      (m) => {
        const z = [-0.28, -0.2, 0.12, 0.27, 0.39, 0.45];
        const pts = z.map((v, i) =>
          at(side * (0.438 - 0.008 * Math.sin(i)), 0.228 + 0.014 * Math.sin(i * 0.65), v),
        );
        for (let j = 1; j < pts.length; j++)
          m.tube(pts[j - 1]!, pts[j]!, 0.0075, 0.0075, m.n(10, 6, 4));
      },
      0,
    );
  }
}
