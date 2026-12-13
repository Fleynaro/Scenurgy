import type { Vec3 } from "@scenurgy/contracts";
import type { HallDetail } from "../../halls/controls";
import { descent, display, profile, Stock, type Piece, seal, sides, walls } from "../kit";

/** The reference map calls this the Laboratory. Fixed analytical fittings
 * are modelled as independent instruments, not interactive actors. */
export const analysisProfile = profile(
  {
    width: [13, 23, 0.1, 15.6, "Chamber width (m)", "Plan"],
    depth: [14, 23, 0.1, 16, "Chamber depth (m)", "Plan"],
    height: [4.8, 8, 0.1, 5.8, "Ceiling height (m)", "Plan"],
    well: [3.3, 4.8, 0.1, 4.1, "Recess radius (m)", "Well"],
    drop: [0.54, 1.24, 0.01, 0.84, "Well depth (m)", "Well"],
    steps: [4, 7, 1, 5, "Steps", "Well"],
    ticks: [42, 144, 1, 90, "Guide lights", "Well"],
    core: [0.83, 1.29, 0.01, 1.23, "Core radius (m)", "Equipment"],
    bands: [3, 9, 1, 6, "Upper casing joints", "Equipment"],
    probes: [1, 5, 1, 3, "Ceiling instruments", "Equipment"],
    extension: [0.12, 0.74, 0.01, 0.42, "Sensor extension (m)", "Equipment"],
    bays: [3, 7, 1, 4, "Service panels per wall", "Equipment"],
  },
  {
    wall: 0x748691,
    trim: 0xb6c4c8,
    stone: 0x3e4e57,
    inlay: 0x32424c,
    floor: 0x8696a1,
    softLight: 0xd6f1ff,
    coolLight: 0x4581ff,
    glass: 0x2456a2,
    opacity: 0.58,
    polish: 0.71,
    grain: 0.03,
  },
);
type Settings = typeof analysisProfile.defaults;

/** Join the rectangle to an inscribed circular pit without punching a hole
 * through an underlying plate. Corners are explicit polar events, otherwise
 * tessellation would trim each outer corner by a small diagonal. Physical
 * walls on the inside of the stair remain below the step tops. */
function laboratoryDeck(p: Piece, c: Settings) {
  const x = c.width / 2,
    d = c.depth / 2,
    r = c.well;
  const corner = Math.atan2(d, x);
  const angles = [
    corner,
    Math.PI - corner,
    Math.PI + corner,
    2 * Math.PI - corner,
    ...Array.from({ length: 65 }, (_, i) => (Math.PI * i) / 32),
  ].sort((a, b) => a - b);
  const pt = (a: number, q: number, h: number): Vec3 => [q * Math.cos(a), h, q * Math.sin(a)];
  const outside = (a: number) =>
    pt(a, Math.min(x / Math.abs(Math.cos(a)), d / Math.abs(Math.sin(a))), 0);
  for (let i = 1; i < angles.length; i++) {
    const a = angles[i - 1] ?? 0,
      b = angles[i] ?? 0;
    if (b - a < 1e-7) continue;
    const u = pt(a, r, 0),
      v = pt(b, r, 0);
    p.face("floor", u, v, outside(b), outside(a), "solid");
    p.face("inset", u, pt(a, r, -c.drop), pt(b, r, -c.drop), v, "solid");
    p.face("floor", [0, -c.drop, 0], pt(b, r, -c.drop), pt(a, r, -c.drop), undefined, "solid");
  }
  // Join the chord of the circular entry to a tangent tread. Use the
  // polygon's actual samples at ±11.25° so the stair meets its rim.
  const angle = Math.PI / 16,
    z = -r * Math.cos(angle),
    half = r * Math.sin(angle);
  const landing = p.child("landing", "landing");
  for (let i = -2; i < 2; i++) {
    const a = 1.5 * Math.PI + (i * Math.PI) / 32,
      b = a + Math.PI / 32;
    landing.face("floor", [0, 0, z], pt(b, r, 0), pt(a, r, 0), undefined, "solid");
  }
  descent(
    p.child("steps", "flight", [0, 0, z]),
    half,
    c.drop,
    Math.min(r - c.core - 0.52, 0.305 * c.steps),
    c.steps,
  );
  for (let i = 0; i < c.ticks; i++) {
    const a = (2 * Math.PI * i) / c.ticks,
      b = p.child("tick" + String(i), "lamp", pt(a, r + 0.24, 0), Math.PI / 2 - a);
    const w = Math.min(0.05, (1.28 * r) / c.ticks);
    b.tile("light", -w, w, -0.183, 0.183, 0.006);
  }
}

/** Casing with a recessed service band, circumferential seam and individual
 * latches. Visual ribs thin out; the cylindrical envelope never changes. */
export function laboratoryCore(p: Piece, c: Settings) {
  const h = c.height + c.drop,
    r = c.core;
  p.turn(
    "wall",
    [
      [0, r],
      [h * 0.31, r],
      [h * 0.33, 0.94 * r],
      [h * 0.36, 0.94 * r],
      [h * 0.37, r],
      [h * 0.53, r],
      [h * 0.64, 1.14 * r],
      [h, 1.14 * r],
    ],
    p.steps(48, 26, 16),
    1.17,
  );
  p.turn(
    "wall",
    [
      [0, r],
      [h * 0.53, r],
      [h * 0.64, 1.14 * r],
      [h, 1.14 * r],
    ],
    24,
    1.17,
    0,
    "proxy",
  );
  p.child("vent", "collar").turn(
    "ink",
    [
      [h * 0.53, r + 0.01],
      [h * 0.64, 1.14 * r + 0.01],
    ],
    p.steps(48, 26, 16),
    1.17,
  );
  p.child("centre", "collar").turn(
    "ink",
    [
      [h * 0.33, r * 0.947],
      [h * 0.36, r * 0.947],
    ],
    p.steps(48, 26, 16),
    1.17,
  );
  for (let i = 0; i < c.bands; i++) {
    const y = h * (0.67 + (0.3 * i) / c.bands);
    p.child("band" + String(i), "joint").turn(
      "alloy",
      [
        [y, r * 1.143],
        [y + 0.021, r * 1.143],
      ],
      p.steps(48, 26, 16),
      1.17,
    );
  }
  for (const s of sides) {
    const latch = p.child(
      "latch" + String(s),
      "frame",
      [0, h * 0.36, s * r],
      s === 1 ? 0 : Math.PI,
    );
    latch.box("alloy", -0.096, 0.096, 0, h * 0.23, -0.12, 0.143);
    display(latch.child("indicator", "console", [0, 0.023, 0.146]), 0.124, 0.24);
  }
}

/** Fixed suspended scanner. A spherical lens and a tapered illuminated
 * instrument share a ceiling guide but not the same optical or collision
 * parts. Only instrument bodies, not readouts, obstruct the work well. */
export function suspendedAnalyzer(p: Piece, c: Settings, globe: boolean) {
  const mast = c.height - 2.71 + c.extension;
  p.turn("alloy", [
    [-mast, 0.089],
    [-mast * 0.76, 0.089],
    [-mast * 0.72, 0.29],
    [0, 0.29],
  ]);
  p.turn(
    "alloy",
    [
      [-mast, 0.089],
      [-mast * 0.76, 0.089],
      [-mast * 0.72, 0.29],
      [0, 0.29],
    ],
    12,
    1,
    0,
    "proxy",
  );
  const sensor = p.child("scanner", "device", [0, -mast, 0]);
  if (globe) {
    const n = p.steps(16, 10, 6);
    sensor.turn(
      "trim",
      Array.from(
        { length: n + 1 },
        (_, i) =>
          [
            -0.41 - 0.41 * Math.cos((Math.PI * i) / n),
            !i || i === n ? 0 : 0.41 * Math.sin((Math.PI * i) / n),
          ] as const,
      ),
    );
    sensor.turn(
      "trim",
      [
        [-0.82, 0.28],
        [-0.64, 0.41],
        [-0.18, 0.41],
        [0, 0.28],
      ],
      12,
      1,
      0,
      "proxy",
    );
    const eye = sensor.child("optic", "screen", [0, -0.4, 0.36]);
    eye.box("ink", -0.15, 0.15, -0.14, 0.14, 0, 0.1);
    eye.rect("cool", -0.084, 0.084, -0.078, 0.078, 0.102);
  } else {
    sensor.turn("ink", [
      [-1.65, 0.065],
      [-0.77, 0.205],
      [-0.76, 0.25],
      [-0.29, 0.25],
      [0, 0.09],
    ]);
    sensor.turn(
      "ink",
      [
        [-1.65, 0.065],
        [-0.77, 0.25],
        [-0.29, 0.25],
        [0, 0.09],
      ],
      12,
      1,
      0,
      "proxy",
    );
    sensor.child("filter", "glazing").turn("glass", [
      [-1.6, 0.073],
      [-0.77, 0.215],
    ]);
    for (const y of [-0.78, -0.53, -0.29]) {
      sensor.child("band" + String(Math.round(-y * 100)), "collar").turn("trim", [
        [y, 0.28],
        [y + 0.04, 0.28],
      ]);
    }
    for (let i = 0; i < 8; i++) {
      const node = sensor.child("rail" + String(i), "rib", [0, 0, 0], (i * Math.PI) / 4);
      node.box("alloy", -0.018, 0.018, -0.79, -0.25, 0.244, 0.271);
      if (p.w.lod !== 2)
        node.face(
          "data",
          [-0.01, -1.51, 0.093],
          [0.01, -1.51, 0.093],
          [0.029, -0.79, 0.225],
          [-0.03, -0.79, 0.225],
        );
    }
  }
}
export function buildAnalysisRoom(lod: HallDetail, edits: Partial<Settings> = {}) {
  const c = analysisProfile.resolve({ ...edits, lod }),
    w = new Stock(c, lod),
    sockets = walls(w);
  const floor = w.room.child("well", "pavement");
  laboratoryDeck(floor, c);
  laboratoryCore(floor.mount("core", "device", [0, -c.drop, 0]), c);
  for (let i = 0; i < c.probes; i++) {
    const a = ((i + 0.1) * Math.PI * 2) / c.probes;
    suspendedAnalyzer(
      w.room.child(
        "probe" + String(i),
        "device",
        [c.well * 0.726 * Math.cos(a), c.height, c.well * 0.726 * Math.sin(a)],
        -Math.PI / 2 - a,
      ),
      c,
      i % 2 === 1,
    );
  }
  for (const s of sides) {
    const wall = w.room.child(
      "service" + String(s),
      "wall",
      [s * (c.width / 2 - 0.24), 0, 0],
      (-s * Math.PI) / 2,
      s > 0,
    );
    const span = (c.depth - 0.78) / c.bays;
    for (let i = 0; i < c.bays; i++) {
      const bay = wall.child("bay" + String(i), "gallery", [(i + 0.5 - c.bays / 2) * span, 0, 0]);
      bay.box(
        "stone",
        -0.48 * span,
        0.48 * span,
        c.height - 0.82,
        c.height - 0.08,
        0,
        0.24,
        "solid",
      );
      bay
        .child("lamp", "lamp")
        .rect("light", -0.456 * span, 0.456 * span, c.height - 0.65, c.height - 0.43, 0.244);
      for (const k of sides) {
        const panel = bay.child("door" + String(k), "panel", [k * 0.21 * span, 0, 0.005]);
        panel.rect("alloy", -0.207 * span, 0.207 * span, 0.052, c.height - 0.89, 0.005);
        panel.rect("wall", -0.18 * span, 0.18 * span, 0.29, c.height - 1.06, 0.01);
        panel
          .child("grip", "key")
          .box("ink", -k * 0.151 * span - 0.032, -k * 0.151 * span + 0.032, 1.05, 1.4, 0.01, 0.095);
      }
      if (i > 0) {
        const pipe = bay.child("tube", "column", [-span * 0.5, 0, 0.21]);
        pipe.turn("alloy", [
          [0, 0.21],
          [1.47, 0.21],
          [1.59, 0.173],
          [c.height - 0.84, 0.173],
        ]);
        pipe.turn(
          "alloy",
          [
            [0, 0.21],
            [c.height - 0.84, 0.21],
          ],
          12,
          1,
          0,
          "proxy",
        );
        display(pipe.child("diagnostic", "console", [0, 1.05, 0.213]), 0.223, 0.34);
      }
    }
  }
  return seal(w, sockets);
}
