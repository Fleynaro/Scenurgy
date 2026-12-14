import type { HallDetail } from "../../halls/controls";
import type { Vec3 } from "@scenurgy/contracts";
import {
  arc,
  descent,
  display,
  type Piece,
  profile,
  seal,
  sides,
  Stock,
  strip,
  walls,
} from "../kit";

/** Briefing Room: the lower stage is reached from the primary portal by
 * stairs. Any optional second passage is level with the stage, NOT the
 * upper landing. Dimensions keep both routes independent of the seating. */
export const briefingProfile = profile(
  {
    width: [14.4, 21, 0.1, 15.8, "Theatre width (m)", "Plan"],
    depth: [16.4, 24, 0.1, 17.6, "Theatre depth (m)", "Plan"],
    height: [5.3, 8.2, 0.1, 6.5, "Ceiling above entrance (m)", "Plan"],
    drop: [1.35, 2.4, 0.05, 1.95, "Stage below entrance (m)", "Stair"],
    steps: [10, 16, 1, 12, "Number of risers", "Stair"],
    run: [3.3, 4.6, 0.1, 4, "Total stair run (m)", "Stair"],
    ranks: [2, 6, 1, 4, "Rows per bank", "Seating"],
    seats: [5, 13, 1, 9, "Seats per rank", "Seating"],
    pitch: [0.3, 0.48, 0.01, 0.42, "Rise per rank (m)", "Seating"],
    arcAngle: [62, 88, 1, 81, "Seating sector (degrees)", "Seating"],
    fins: [6, 14, 1, 9, "Luminous piers per wall", "Lighting"],
    radius: [0.69, 1.09, 0.01, 0.98, "Projector radius (m)", "Holotable"],
    globe: [0, 2.1, 0.1, 1.7, "Projection radius · 0 off (m)", "Holotable"],
    tilt: [-38, 38, 1, 21, "Inclination (degrees)", "Holotable"],
    rays: [12, 42, 1, 26, "Projector channels", "Holotable"],
  },
  {
    wall: 0xcac9cc,
    trim: 0xe6e4df,
    stone: 0x48526a,
    inlay: 0x535b6e,
    floor: 0x9b99a3,
    fabric: 0x685044,
    gold: 0xa26841,
    glass: 0x559fed,
    opacity: 0.16,
    coolLight: 0x5aabfb,
    softLight: 0xfff3db,
    grain: 0.08,
  },
);
type Settings = typeof briefingProfile.defaults;

/** Independent holotable. The optical projection floats clear of the
 * furniture: it must not appear in the physical collider. A thin slightly
 * tilted annulus across the translucent globe echoes the reference. */
export function holoProjector(p: Piece, c: Settings) {
  const r = c.radius;
  const base = p.child("support", "foot");
  base.turn("ink", [
    [0, 0.58 * r],
    [0.17, 0.58 * r],
    [0.58, 0.36 * r],
    [0.71, 0.76 * r],
  ]);
  const rim = p.child("rim", "console");
  rim.turn("alloy", [
    [0.54, 0.47 * r],
    [0.69, r],
    [0.815, r],
    [0.815, 0.86 * r],
    [1.17, 0.48 * r],
    [1.17, 0],
  ]);
  const optic = rim.child("emitter", "lamp");
  optic.turn("cool", [
    [1.174, 0.36 * r],
    [1.174, 0],
  ]);
  p.turn(
    "ink",
    [
      [0, 0.58 * r],
      [0.54, 0.58 * r],
      [0.69, r],
      [0.815, r],
      [1.17, 0.48 * r],
      [1.17, 0],
    ],
    20,
    1,
    0,
    "proxy",
  );
  for (let i = 0; i < c.rays; i++) {
    const led = rim.child("strip" + String(i), "key", [0, 0, 0], (2 * Math.PI * i) / c.rays);
    const width = (r * 0.42 * Math.PI) / c.rays;
    led.face(
      "ink",
      [-width, 0.82, 0.87 * r],
      [width, 0.82, 0.87 * r],
      [width * 0.6, 1.17, 0.496 * r],
      [-width * 0.6, 1.17, 0.496 * r],
    );
    if (!p.w.lod || i % 2 === 0)
      led.tile(i % 3 ? "cool" : "signal", -width * 0.63, width * 0.63, r * 0.89, r * 0.96, 0.821);
  }
  if (!c.globe) return;
  const orb = p.child("projection", "glazing", [0, 1.39 + c.globe, 0]);
  // Profile latitudes share rings at both poles. Using a literal zero
  // there avoids a phantom circle of nearly degenerate triangles.
  const n = p.steps(18, 12, 8),
    g = c.globe;
  orb.turn(
    "glass",
    Array.from(
      { length: n + 1 },
      (_, i) =>
        [
          -g * Math.cos((Math.PI * i) / n),
          !i || i === n ? 0 : g * Math.sin((Math.PI * i) / n),
        ] as const,
    ),
    2 * n,
  );
  const a = (c.tilt * Math.PI) / 180;
  const band = (i: number, r: number): Vec3 => {
    const t = (Math.PI * i) / n;
    return [r * Math.cos(t), r * Math.sin(t) * Math.sin(a), r * Math.sin(t) * Math.cos(a)];
  };
  const orbit = orb.child("orbit", "inlay");
  for (let i = 0; i < 2 * n; i++)
    orbit.face(
      "cool",
      band(i, g * 1.18),
      band(i + 1, g * 1.18),
      band(i + 1, g * 1.203),
      band(i, g * 1.203),
    );
  if (p.w.lod !== 2) {
    // Partial meridians read as a star map, not a second opaque model.
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4,
        sliver = orb.child("plot" + String(i), "joint", [0, 0, 0], t);
      const pt = (j: number, k: number): Vec3 => [k * g, g * Math.sin(j), g * 1.006 * Math.cos(j)];
      for (let j = 0; j < n; j++) {
        const f = -1.12 + (2.24 * j) / n;
        if ((i + j) % 4 !== 0)
          sliver.face("data", pt(f, 0), pt(f, 0.005), pt(f + 1.9 / n, 0.005), pt(f + 1.9 / n, 0));
      }
    }
  }
}

/** Freestanding command display with two small status terminals. The
 * transparent pane is a real obstruction; the overlay is purely visual. */
export function projectionScreen(p: Piece, span: number, h: number) {
  const a = span / 2;
  p.box("alloy", -a, a, 0, 0.94, -0.38, 0.38, "solid");
  p.child("pane", "glazing").face(
    "glass",
    [-a, 0.94, 0],
    [a, 0.94, 0],
    [a, h, 0],
    [-a, h, 0],
    "solid",
  );
  for (const s of sides) {
    const post = p.child("beam" + String(s), "frame", [s * a, 0, 0]);
    post.box("trim", -0.082, 0.082, 0.88, h, -0.1, 0.1, "solid");
    for (const j of [1, 2, 3]) {
      const key = post.child("light" + String(j), "key", [0, 0.94 + ((h - 0.94) * j) / 4, 0.102]);
      key.rect("ink", -0.095, 0.095, -0.14, 0.14, 0.003);
      key.rect("signal", -0.041, 0.041, -0.08, 0, 0.007);
      key.rect("light", -0.041, 0.041, 0.025, 0.1, 0.007);
    }
    display(p.child("controls" + String(s), "console", [s * a * 0.5, 0.17, 0.386]), a * 0.86, 0.59);
  }
  p.child("edge", "lintel").box("wall", -a - 0.13, a + 0.13, h - 0.29, h, -0.12, 0.12, "solid");
  for (let i = 0; i < 14; i++) {
    const x = a * ((2 * (i + 0.5)) / 14 - 1);
    p.child("grid" + String(i), "rib").rect("trim", x - 0.044, x + 0.044, 0.86, 1.25, 0.008);
  }
}

/** Two curved seating banks. Wedges have actual risers and end cheeks;
 * seat pads are semantic occurrences, never a striped wall texture. */
function rake(p: Piece, c: Settings) {
  const sweep = (c.arcAngle * Math.PI) / 180,
    inner = 3.92,
    dr = (c.width / 2 - inner - 0.94) / c.ranks;
  for (let i = 0; i < c.ranks; i++) {
    const row = p.child("rank" + String(i), "landing");
    const y = (i + 1) * c.pitch,
      r = inner + i * dr;
    arc(row, "inset", r, r + dr, y, -sweep / 2, sweep, 32, 0);
    const pitch = sweep / c.seats;
    for (let j = 0; j < c.seats; j++) {
      const a = -sweep / 2 + j * pitch;
      const seat = row.child("seat" + String(j), "seat");
      arc(
        seat,
        "leather",
        r + 0.12 * dr,
        r + 0.79 * dr,
        y + 0.008,
        a + pitch * 0.061,
        pitch * 0.878,
        seat.steps(6, 3, 1),
      );
      if (p.w.lod !== 2)
        arc(
          seat,
          "gold",
          r + 0.09 * dr,
          r + 0.114 * dr,
          y + 0.009,
          a + pitch * 0.061,
          pitch * 0.878,
          4,
        );
    }
  }
}

export function buildBriefingRoom(lod: HallDetail, edits: Partial<Settings> = {}) {
  const c = briefingProfile.resolve({ ...edits, lod }),
    w = new Stock(c, lod);
  const x = c.width / 2,
    d = c.depth / 2,
    h = c.height + c.drop;
  const sockets = walls(w, -c.drop, -c.drop, true);
  const stage = w.room.child("stage", "pavement", [0, -c.drop, 0]);
  stage.box("floor", -x, x, -0.21, 0, -d, d, "solid");
  const apron = w.room.child("landing", "landing", [0, 0, -d]);
  apron.box("inset", -2, 2, -c.drop, 0, 0, 1, "solid");
  descent(apron.child("stairs", "flight", [0, 0, 1]), 1.52, c.drop, c.run, c.steps);
  // The inner stair narrows after the entrance landing. Retaining cheeks
  // are measured from its two sides rather than protruding into a door.
  for (const s of sides) {
    const cheek = apron.child("rail" + String(s), "cheek", [s * 1.74, 0, 1]);
    const pt = (u: number, z: number): Vec3 => [u, 0.36 - (c.drop * z) / c.run, z];
    cheek.face("trim", pt(-0.22, 0), pt(-0.22, c.run), pt(0.22, c.run), pt(0.22, 0), "solid");
    for (const u of [-0.22, 0.22])
      cheek.face("stone", pt(u, 0), pt(u, c.run), [u, -c.drop, c.run], [u, -c.drop, 0], "solid");
    cheek.face(
      "inset",
      pt(-0.22, c.run),
      pt(0.22, c.run),
      [0.22, -c.drop, c.run],
      [-0.22, -c.drop, c.run],
      "solid",
    );
    rake(stage.child("bank" + String(s), "gallery", [0, 0, 0.2], s < 0 ? Math.PI : 0), c);
    const wall = stage.child(
      "lining" + String(s),
      "wall",
      [s * (x - 0.236), 0, 0],
      (-s * Math.PI) / 2,
      s > 0,
    );
    for (let i = 0; i < c.fins; i++) {
      const pier = wall.child("fin" + String(i), "pier", [
        ((i + 0.5 - c.fins / 2) * (c.depth - 0.9)) / c.fins,
        0,
        0,
      ]);
      pier.box("stone", -0.386, 0.386, 0, h, 0, 0.143, "solid");
      strip(pier, "gold", 0, 0.37, h - 0.37, 0.137, 0.15);
      strip(pier.child("light", "lamp"), "light", 0, 0.43, h - 0.43, 0.089, 0.155);
    }
  }
  const inlay = stage.child("carpet", "medallion", [0, 0, 0.4]);
  arc(inlay, "inset", 0, 2.86, 0.004);
  arc(inlay, "floor", 0, 2.37, 0.006);
  arc(inlay, "gold", 2.42, 2.47, 0.007);
  for (let i = 0; i < 32; i++)
    arc(
      inlay.child("petal" + String(i), "inlay"),
      "trim",
      2.57,
      2.72,
      0.009,
      (i * Math.PI) / 16,
      0.13,
      inlay.steps(5, 3, 2),
    );
  const offset = c.rearExit ? -(x * 0.622) : 0;
  if (!c.rearExit)
    for (const s of sides)
      for (const i of [0, 1, 2]) {
        const fin = stage.child(
          "rearFin" + String(s) + "-" + String(i),
          "pier",
          [s * (3.36 + (i * (x - 3.9)) / 2), 0, d - 0.244],
          Math.PI,
          true,
        );
        fin.box("stone", -0.34, 0.34, 0, h, 0, 0.12, "solid");
        strip(fin, "gold", 0, 0.32, h - 0.38, 0.131, 0.121);
        strip(fin.child("light", "lamp"), "light", 0, 0.39, h - 0.44, 0.085, 0.124);
      }
  projectionScreen(
    stage.mount("screen", "console", [offset, 0, d - 1.53], Math.PI),
    3.03,
    h * 0.72,
  );
  for (const s of sides) {
    // Clear the lower passage on a two-exit variant by moving this whole
    // assembly to the wall beside it rather than publishing a blocked port.
    const pier = stage.mount(
      "post" + String(s),
      "column",
      [offset + s * 2.28, 0, d - 1.54],
      Math.PI,
    );
    pier.turn("stone", [
      [0, 0.51],
      [h, 0.51],
    ]);
    pier.turn(
      "stone",
      [
        [0, 0.51],
        [h, 0.51],
      ],
      16,
      1,
      0,
      "proxy",
    );
    strip(pier.child("light", "lamp"), "light", 0, 0.45, h - 0.45, 0.105, 0.516);
  }
  holoProjector(stage.mount("projector", "console", [0, 0, 1.16]), c);
  return seal(w, sockets);
}
