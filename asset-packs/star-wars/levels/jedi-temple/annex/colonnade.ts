import type { Coat } from "../halls/identity";
import type { Socket } from "@scenurgy/levels-pack";
import { type HallControls, type HallDetail } from "../halls/controls";
import { type Piece, Stock, sides, portal, seal, display, strip } from "./kit";

/** Along +Z from the centre of the entry. The selected turn is a signed
 * quarter-turn AFTER the first straight leg, never a global rotation. */
export const runFields = {
  width: [6.8, 9, 0.1, 7.6, "Clear hall envelope (m)", "Plan"],
  depth: [18, 38, 0.1, 24, "Entry to far outside wall (m)", "Plan"],
  height: [4.3, 7, 0.1, 4.8, "Clear ceiling (m)", "Plan"],
  turn: [-1, 1, 1, 0, "Turn · −1 to −X / 0 straight / +1 to +X", "Plan"],
  returnLength: [7, 26, 0.1, 13, "Straight after turn (m)", "Plan"],
  sidePort: [-1, 1, 1, 0, "Side exit · −1 to −X / 0 sealed / +1 to +X", "Passages"],
  piers: [2, 8, 1, 5, "Pairs per straight leg", "Structure"],
  radius: [0.23, 0.45, 0.01, 0.34, "Column radius (m)", "Structure"],
  runnerWidth: [1.4, 3.6, 0.05, 2, "Runner width (m)", "Pavement"],
  markers: [4, 28, 1, 14, "Inlay / weave repeats per leg", "Pavement"],
} as const;
type Run = HallControls & Record<keyof typeof runFields, number>;
/** One mirrored pair of a tech or stone colonnade. Local +Z points into
 * the passage. A cylinder and curved foot are separate contact features. */
export function instrumentPier(p: Piece, h: number, r: number) {
  const neck = r * 2.6;
  const post = p.child("shaft", "column", [0, 0, 0.45]);
  post.turn("stone", [
    [0, r],
    [h, r],
  ]);
  post.turn(
    "stone",
    [
      [0, r],
      [h, r],
    ],
    16,
    1,
    0,
    "proxy",
  );
  for (const s of sides) {
    const b = p.child(s < 0 ? "foot" : "head", s < 0 ? "plinth" : "capital");
    const bottom = s < 0 ? 0 : h;
    const y = (t: number) => bottom - s * t;
    const width = r + 0.116;
    // A quarter-circle cove runs from the horizontal apron to the
    // colonnette. Axial strips form the side cheeks at the same stations.
    const point = (u: number) =>
      [y(neck * (1 - Math.cos(u))), 0.37 + neck * (1 - Math.sin(u))] as const;
    const n = p.steps(12, 7, 4);
    for (let i = 0; i < n; i++) {
      const [y0, z0] = point((i * Math.PI) / (2 * n)),
        [y1, z1] = point(((i + 1) * Math.PI) / (2 * n));
      b.face("trim", [-width, y0, z0], [-width, y1, z1], [width, y1, z1], [width, y0, z0]);
      for (const x of [-width, width])
        b.face("wall", [x, y0, 0], [x, y1, 0], [x, y1, z1], [x, y0, z0]);
    }
    // Exact, deterministic proxy sampling avoids a full bounding box
    // blocking a walker's shins in the empty concavity.
    for (let i = 0; i < 10; i++) {
      const [y0, z0] = point((i * Math.PI) / 20),
        [y1, z1] = point(((i + 1) * Math.PI) / 20);
      b.box(
        "stone",
        -width,
        width,
        Math.min(y0, y1),
        Math.max(y0, y1),
        0,
        Math.max(z0, z1),
        "proxy",
      );
    }
    if (s < 0) {
      const led = b.child("guide", "lamp");
      led.box("ink", -width, width, 0, 0.053, neck + 0.38, neck + 0.57);
      led.tile("light", 0.038 - width, width - 0.038, neck + 0.41, neck + 0.54, 0.054);
    }
  }
}

/** Rectangular wall-side kiosk. The sloping front leans back near the
 * display, with a recessed chart and lower status strips. */
export function pedestalScreen(p: Piece, width: number, h: number) {
  const b = width / 2;
  p.box("trim", -b, b, 0, h, 0, 0.39, "solid");
  p.child("plinth", "plinth").box("ink", -b + 0.025, b - 0.025, 0, 0.12, 0.39, 0.42);
  p.child("door", "panel").rect("alloy", -0.78 * b, 0.78 * b, 0.16, h * 0.65, 0.394);
  display(p.child("monitor", "console", [0, h * 0.705, 0.396]), width * 0.9, h * 0.25);
  p.child("alarm", "lamp").rect("signal", 0.58 * b, 0.68 * b, 0.21, 0.39, 0.398);
}

/** The visible surface is a partition, never a decal over a slab. This
 * matters with a long oblique camera frustum: millimetre offsets at the
 * far end can quantise to exactly the same depth. Contact uses a single
 * uninterrupted plane. There is intentionally no internal end cap. */
function slab(p: Piece, r: number, len: number, outer: readonly number[]) {
  p.face("floor", [-r, 0, 0], [-r, 0, len], [r, 0, len], [r, 0, 0], "proxy");
  p.tile("floor", -r, r, 0, len, -0.23);
  for (const s of outer)
    p.face("floor", [s * r, 0, 0], [s * r, 0, len], [s * r, -0.23, len], [s * r, -0.23, 0]);
}
/** Quarter arc strip. Angles run from the spine of the first leg toward
 * the final bearing: x = hand × (r − radius cos θ), z = radius sin θ.
 * Width station q is signed from the centreline towards the bend centre. */
function elbow(p: Piece, c: Run, formal: boolean) {
  const r = c.width / 2,
    hand = c.turn,
    w = c.runnerWidth / 2;
  const floor = p.child("floor", "pavement");
  slab(floor, r, 2 * r, [-hand]);
  floor.face("floor", [-r, 0, 2 * r], [r, 0, 2 * r], [r, -0.23, 2 * r], [-r, -0.23, 2 * r]);
  p.child("lid", "roof", [0, c.height, 0], 0, true).box("trim", -r, r, 0, 0.2, 0, 2 * r, "solid");
  const elbowWall = p.child("outer", "wall", [0, 0, 0], 0, true);
  // These walls stop at the joining planes. Nothing is placed in either
  // of the two ends which mate to a straight leg.
  elbowWall.box("wall", -r, r, 0, c.height, 2 * r - 0.23, 2 * r, "solid");
  elbowWall.box(
    "wall",
    hand > 0 ? -r : r - 0.23,
    hand > 0 ? 0.23 - r : r,
    0,
    c.height,
    0,
    2 * r - 0.23,
    "solid",
  );
  const stripe = p.child("curve", "runner");
  const n = p.steps(34, 20, 12);
  // A ray from the inner corner reaches the first square edge at
  // 2r/max(cos,sin). n is even so both strips share the diagonal corner.
  const point = (i: number, q?: number) => {
    const angle = (i * Math.PI) / (2 * n),
      c = Math.cos(angle),
      s = Math.sin(angle);
    const radius = q === undefined ? (2 * r) / Math.max(c, s) : r - q;
    return [hand * (r - radius * c), 0, radius * s] as const;
  };
  for (let i = 0; i < n; i++) {
    const band = (a: number, b: number, coat: Coat) => {
      stripe.face(coat, point(i, a), point(i + 1, a), point(i + 1, b), point(i, b));
    };
    floor.face("floor", point(i), point(i + 1), point(i + 1, -w), point(i, -w));
    floor.face("floor", point(i, w), point(i + 1, w), [hand * r, 0, 0]);
    if (formal) band(-w, w, "carpet");
    else {
      band(-w, -0.48 * w, "inset");
      band(0.48 * w, w, "inset");
      band(-0.48 * w, -0.088, "trim");
      band(0.088, 0.48 * w, "trim");
      band(-0.088, 0.088, i % 3 === 0 ? "inset" : "trim");
    }
  }
  for (const s of sides) {
    const plaque = p.child(
      "turn" + String(s),
      "frame",
      s < 0 ? [0, 0, 2 * r - 0.234] : [-hand * (r - 0.234), 0, r],
      s < 0 ? Math.PI : (hand * Math.PI) / 2,
      true,
    );
    plaque.rect("trim", -r * 0.78, r * 0.78, 0.23, c.height - 0.23, 0);
    for (const k of [-1, 0, 1]) {
      const sconce = plaque.child("panel" + String(k), "sconce", [k * r * 0.52, 0, 0.01]);
      sconce.rect("wall", -r * 0.22, r * 0.22, 0.34, c.height - 0.34, 0);
      strip(sconce.child("bar", "lamp"), "light", 0, c.height * 0.35, c.height * 0.65, 0.073, 0.01);
    }
  }
}

/** The two passage families share an exact contact envelope and jamb
 * planner. Their columns, inlays, bays and lighting are independent parts. */
export function colonnade<C extends Run>(
  c: C,
  lod: HallDetail,
  formal: boolean,
  bay: (p: Piece, c: C, i: number, pitch: number, canPlace: boolean) => void,
) {
  const w = new Stock(c, lod),
    r = c.width / 2,
    d = c.depth / 2,
    hand = c.turn;
  const sockets: Socket[] = [];
  portal(w, sockets, "front", [0, 0, -d], 0, c.width, c.height, true, formal);
  const a = c.turn ? c.depth - c.width : c.depth;
  // Reserve a centred side opening spanning at least one full bay.
  // Re-sample the station count rather than packing posts into the jamb.
  function leg(p: Piece, length: number, entry: boolean) {
    const floor = p.child("slab", "pavement");
    slab(floor, r, length, sides);
    p.child("ceiling", "roof", [0, c.height, 0], 0, true).box(
      "wall",
      -r,
      r,
      0,
      0.2,
      0,
      length,
      "solid",
    );
    const rug = floor.child("stripe", "runner"),
      half = c.runnerWidth / 2;
    const start = entry ? 0.24 : 0,
      end = entry && hand ? length : length - 0.24;
    for (const s of sides) {
      const left = s < 0 ? -r : half,
        right = s < 0 ? -half : r;
      floor.tile("floor", left, right, 0, length, 0);
    }
    if (start > 0) floor.tile("floor", -half, half, 0, start, 0);
    if (end < length) floor.tile("floor", -half, half, end, length, 0);
    if (formal) rug.tile("carpet", -0.97 * half, 0.97 * half, start, end, 0);
    else {
      rug.tile("inset", -half, -half * 0.48, start, end, 0);
      rug.tile("inset", half * 0.48, half, start, end, 0);
      rug.tile("trim", -half * 0.48, -0.088, start, end, 0);
      rug.tile("trim", 0.088, half * 0.48, start, end, 0);
    }
    const n = entry ? c.markers : Math.max(3, Math.round((c.markers * length) / a));
    for (let i = 0; i < n; i++) {
      const z = start + ((end - start) * (i + 0.5)) / n,
        marker = rug.child("mark" + String(i), "inlay", [0, 0, z]);
      if (formal) {
        const dz = (0.5 * (end - start)) / n;
        for (const s of sides)
          marker.tile(
            i % 2 ? "leather" : "banner",
            s < 0 ? -half : 0.97 * half,
            s < 0 ? -0.97 * half : half,
            -dz,
            dz,
            0,
          );
      } else {
        const dz = (0.285 * (end - start)) / n;
        const span = (0.5 * (end - start)) / n;
        marker.tile("trim", -0.088, 0.088, -span, -dz, 0);
        marker.tile("inset", -0.088, 0.088, -dz, dz, 0);
        marker.tile("trim", -0.088, 0.088, dz, span, 0);
        const light = p.child("light" + String(i), "lamp", [0, c.height - 0.011, z], 0, true);
        light.tile("light", -0.23, 0.23, -dz, dz, 0);
      }
    }
    const centres = Math.min(c.piers, Math.floor(length / 2.05)),
      pitch = length / centres;
    for (const s of sides) {
      const wall = p.child(
        "side" + String(s),
        "wall",
        [s * r, 0, length / 2],
        (-s * Math.PI) / 2,
        // The inspection eye is on +X,+Z. After a quarter turn local
        // X points toward −hand × Z, so the near flank must switch too.
        entry ? s === 1 : s === -hand,
      );
      const exit = entry && c.sidePort === s;
      // Leave space for one closed bulkhead on the right even without a
      // branch request. Move no post to a seam or into a neighbouring arm.
      const door = entry && (exit || s === 1);
      const jamb = c.portalWidth / 2 + 0.43;
      if (door) {
        portal(w, sockets, "spur" + String(s), wall.at, wall.yaw, length, c.height, exit);
      } else wall.box("wall", -length / 2, length / 2, 0, c.height, 0, 0.23, "solid");
      if (!formal && !door)
        for (let j = 0; j < 5; j++) {
          const y = c.height * (0.38 + j * 0.096);
          wall
            .child("seam" + String(j), "joint")
            .rect("inset", 0.36 - length / 2, length / 2 - 0.36, y, y + 0.032, 0.235);
        }
      for (let i = 0; i < centres; i++) {
        const x = (i + 0.5) * pitch - length / 2;
        if (door && Math.abs(x) < jamb + c.radius + 0.25) continue;
        const host = wall.child("bay" + String(i), "structure", [x, 0, 0.23]);
        bay(host, c, i, pitch, !door && i < centres - 1 && s < 0);
        if (
          i === Math.floor(centres / 2) ||
          pitch <= 2.3 ||
          (door && Math.abs(x + 0.31 * pitch) < jamb + 0.28)
        )
          continue;
        if (formal) {
          const gap = host.child("tablet", "panel", [pitch * 0.31, 0, 0.016]);
          gap.rect("trim", -0.24, 0.24, 0.57, c.height - 0.54, 0.002);
          gap.rect("wall", -0.185, 0.185, 0.66, c.height - 0.63, 0.005);
          gap.child("sconce", "sconce").box("gold", -0.042, 0.042, 2.08, 2.14, 0, 0.245);
          gap.child("light", "lamp").box("light", -0.047, 0.047, 1.91, 2.38, 0.24, 0.327);
        }
      }
    }
  }
  leg(w.room.child("first", "gallery", [0, 0, -d]), a, true);
  if (hand) {
    const z = d - c.width;
    elbow(w.room.child("bend", "gallery", [0, 0, z]), c, formal);
    leg(
      w.room.child("second", "gallery", [hand * r, 0, z + r], (hand * Math.PI) / 2),
      c.returnLength,
      false,
    );
    portal(
      w,
      sockets,
      "back",
      [hand * (r + c.returnLength), 0, z + r],
      (-hand * Math.PI) / 2,
      c.width,
      c.height,
      c.rearExit,
      formal,
    );
  } else portal(w, sockets, "back", [0, 0, d], Math.PI, c.width, c.height, c.rearExit, formal);
  return seal(w, sockets);
}
