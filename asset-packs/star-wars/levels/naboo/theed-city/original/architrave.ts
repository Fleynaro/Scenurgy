import { type Mason, Jig } from "../kit";
import type { OriginalControls } from "./controls";
import { survey, datum } from "./survey";

/** Blind paired panels terminating the hall. The centre meeting stile
 * spans the measured shadow gap between two stone shutters. This is a
 * static external boundary, not a sixteenth invented playable gate. */
export function blindGate(
  k: Mason,
  f: Jig,
  id: string,
  width: number,
  height: number,
  meeting: number,
  rows: number,
) {
  const face = width * 0.5;
  k.box(f, id + ".stile", "crossbar", "bronze", -meeting, meeting, 0, height, -0.09, 0.105, true);
  k.box(f, id + ".cap", "lintel", "rib", -face, face, height * 0.958, height, -0.02, 0.15);
  for (const s of [-1, 1]) {
    const ledge = f.move(((face + meeting) * s) / 2, 0, 0),
      a = (face - meeting) / 2;
    k.box(ledge, id + ".field" + s, "coffer", "copper", -a, a, 0.02, height * 0.958, 0.015, 0.04);
    k.box(ledge, id + ".foot" + s, "plinth", "bronze", -a, a, 0, height * 0.064, 0.03, 0.18);
    for (const t of [-1, 1]) {
      const rail = ledge.move((a - 0.074) * t, 0, 0);
      k.box(
        rail,
        id + ".edge" + s + "." + t,
        "jamb",
        "bronze",
        -0.082,
        0.082,
        0,
        height * 0.958,
        0.04,
        0.18,
      );
    }
    if (k.c.lod === 2) continue;
    for (let i = 0; i < rows; i++) {
      const bottom = height * (0.064 + (i * 0.894) / rows),
        top = height * (0.064 + ((i + 1) * 0.894) / rows);
      const name = id + ".frame" + s + "." + i;
      k.box(
        ledge,
        name,
        "coffer",
        "bronze",
        -a + 0.28,
        a - 0.28,
        bottom + 0.11,
        top - 0.11,
        0.035,
        0.097,
      );
      k.box(
        ledge,
        name + ".recess",
        "reveal",
        "slate",
        -a + 0.4,
        a - 0.4,
        bottom + 0.2,
        top - 0.29,
        0.095,
        0.108,
      );
      k.box(
        ledge,
        name + ".bar",
        "course",
        "gold",
        -a + 0.25,
        a - 0.25,
        top - 0.18,
        top - 0.11,
        0.11,
        0.164,
      );
      if (!k.c.lod) {
        k.box(
          ledge,
          name + ".field",
          "coffer",
          "copper",
          -a + 0.5,
          a - 0.5,
          bottom + 0.32,
          top - 0.42,
          0.105,
          0.126,
        );
        k.box(
          ledge,
          name + ".post",
          "armature",
          "gold",
          -0.028,
          0.028,
          bottom + 0.32,
          top - 0.42,
          0.12,
          0.152,
        );
      }
    }
  }
}
export function addressHall(k: Mason, c: OriginalControls) {
  const u = c.units;
  blindGate(
    k,
    survey(7394, -128, -4168, 0, datum.units / u),
    "terminal",
    516 / u,
    576 / u,
    9 / u,
    c.relief + 1,
  );
}

/** Retaining cheek underneath an inclined handrail. The wear surface is
 * separate (it has its own thickness and slope); never level a rise by
 * installing a tall rectangular slab over the foot of a flight. */
export function cheek(
  k: Mason,
  f: Jig,
  id: string,
  run: number,
  a: number,
  b: number,
  depth: number,
) {
  if (Math.min(run, a, b, depth) <= 0) throw RangeError("Invalid ramp cheek");
  const section = (z: number) =>
    [f.p(0, 0, z), f.p(run, 0, z), f.p(run, b, z), f.p(0, a, z)] as const;
  k.prism(id, "stringer", "wall", section(-depth), section(0), true);
  if (k.c.lod === 2) return;
  if (!k.c.lod && k.detail > 1) {
    // The reference stair has short stepped brick returns on the very
    // same plane as the continuous stringer. Dress the two cheeks just
    // inside the coping overhang, leaving the structural section alone.
    const skin = Math.min(0.016, depth * 0.08);
    const [a0, b0, c0, d0] = section(-depth - skin);
    k.face(id + ".outer", "flank", "wall", d0, c0, b0, a0);
    k.face(id + ".inner", "flank", "wall", ...section(skin));
  }
  const fascia = (z: number) =>
    [f.p(0, a - 0.08, z), f.p(run, b - 0.08, z), f.p(run, b, z), f.p(0, a, z)] as const;
  k.prism(id + ".cap", "coping", "rib", fascia(-depth - 0.025), fascia(0.025));
}
export function westernRamps(k: Mason, c: OriginalControls) {
  const u = c.units;
  const at = (x: number, y: number, z: number) => survey(x, y, z, -Math.PI / 2, datum.units / u);
  // A quarter-turn makes transverse X along the run, and -Z into the stair.
  cheek(k, at(1728, 150, -1076), "western.left", 484 / u, 164 / u, 8 / u, 36 / u);
  cheek(k, at(1728, 150, -4), "western.right", 484 / u, 8 / u, 164 / u, 36 / u);
  // Return the handrail around the exposed face of the upper landing.
  cheek(k, at(1728, 156, -1848), "western.apron", 772 / u, 164 / u, 164 / u, 36 / u);
  // The gentle slopes leave an unobserved space behind their high ends.
  // A skirt closes those returns; the play surface is never displaced.
  k.box(
    at(1764, 150, -1076),
    "western.apron.rise",
    "riser",
    "wall",
    -0.01,
    0.12,
    0,
    132 / u,
    -296 / u,
    0,
    true,
  );
  k.box(
    at(1764, 150, 480),
    "western.apron.fall",
    "riser",
    "wall",
    -0.12,
    0.01,
    0,
    132 / u,
    -296 / u,
    0,
    true,
  );
}

/** Exterior tower returns. Some legacy sky-edge façades have a narrow
 * cap and two jambs visible from inside the courtyard but no masonry on
 * the back at all. Recess this tapered return into the missing side; no
 * pier or other solid may extend into an active street / upper gallery. */
export function watchDrum(k: Mason, f: Jig, id: string, r: number, top: number, tiers: number) {
  const sides = k.c.lod === 2 ? 8 : 16;
  k.lathe(
    f,
    id + ".core",
    "drum",
    "wall",
    [
      [0, r],
      [top * 0.21, r * 0.98],
      [top * 0.23, r * 0.87],
      [top * 0.6, r * 0.87],
      [top * 0.625, r * 0.94],
      [top * 0.644, r * 0.76],
      [top * 0.975, r * 0.76],
      [top, r * 0.97],
    ],
    sides,
  );
  const collar = (key: string, y: number, width: number) => {
    k.lathe(
      f,
      id + key,
      "cornice",
      "rib",
      [
        [y, width * 0.92],
        [y + 0.16, width],
        [y + 0.3, width],
      ],
      sides,
    );
  };
  collar(".collar", top - 0.27, r * 1.05);
  collar(".landing", top * 0.613, r * 0.99);
  if (k.c.lod === 2) return;
  for (let i = 0; i < tiers; i++) {
    const floor = top * (0.235 + (i * 0.355) / tiers);
    collar(".ring" + i, floor, r * 0.92);
    for (let j = 0; j < 8; j++) {
      const p = id + ".niche" + i + "." + j,
        g = new Jig(f.at, (j * Math.PI) / 4).move(0, floor, r * 0.873);
      const a = r * 0.128,
        h = (top * 0.3) / tiers;
      k.box(g, p, "reveal", "slate", -a, a, 0.5, h, -r * 0.09, 0.047);
      k.box(g, p + ".sill", "coping", "rib", -1.19 * a, 1.19 * a, 0.34, 0.5, -0.16, 0.17);
      k.box(g, p + ".head", "lintel", "rib", -a * 1.1, a * 1.1, h, h + 0.14, -0.16, 0.14);
      if (!k.c.lod) k.box(g, p + ".bar", "crossbar", "bronze", -0.043, 0.043, 0.5, h, 0.026, 0.072);
    }
  }
}
export function westernTowers(k: Mason, c: OriginalControls) {
  const u = c.units;
  for (const [id, x, y, z, r, n] of [
    ["southWest", 268, 1396, 968, 173, 3],
    ["westSpire", 324, 1272, -1764, 173, 3],
    ["southSpire", 1040, 996, 1416, 158, 2],
    ["northDrum", 1034, 1026, -2294, 343, 2],
  ] as const)
    watchDrum(k, survey(x, -186, z, 0, datum.units / u), id, r / u, (y + 186) / u, n);
}
/** The low stone returns and sloping baluster caps were assigned a very
 * light trim material in the source even where they enclose the underside
 * of a landing. Restore the structural runs first, then the mouldings. */
export function returns(k: Mason, c: OriginalControls, room: string) {
  const u = c.units;
  const at = (x: number, y: number, z: number, a: number) =>
    survey(x, y, z, (a * Math.PI) / 180, datum.units / u);
  const sections: readonly (readonly [number, number, number, number, number, number])[] =
    room === "westGallery"
      ? [
          [1372, 156, -1268, 90, 580, 64],
          [1244, 156, -1268, 0, 128, 64],
          [1764, 288, 756, 90, 276, 32],
          [1244, 8, 868, 180, 524, 212],
        ]
      : room === "outerCourt"
        ? [
            [448, 900, 1096, 90, 288, 140],
            [448, 900, 808, 180, 360, 140],
            [88, 900, 808, -90, 288, 140],
          ]
        : room === "eastGallery"
          ? [
              [6716, 292, -196, 0, 104, 168],
              [6604, -108, 520, 180, 256, 416],
            ]
          : room === "eastCourt"
            ? [
                [7460, 820, -1148, -90, 680, 20],
                [7644, 788, -1164, 180, 200, 32],
                [7444, 788, -452, 0, 200, 32],
                [7444, 788, -1164, -90, 712, 32],
              ]
            : room === "southWalk"
              ? [
                  [4636, 188, 1732, 90, 400, 28],
                  [3780, 188, 1332, 0, 840, 28],
                  [4620, 188, 1332, -90, 384, 28],
                  [4560, 24, 1604, 90, 160, 144],
                  [4556, 276, 1608, 90, 168, 44],
                  [4552, 184, 1604, 90, 160, 80],
                  [3848, 184, 1444, -90, 160, 80],
                  [3844, 276, 1440, -90, 168, 44],
                  [3840, 24, 1444, -90, 160, 144],
                  [4620, 188, 1716, 180, 840, 28],
                  [3780, 188, 1716, 90, 384, 28],
                ]
              : [];
  for (const [i, [x, y, z, yaw, w, h]] of sections.entries()) {
    k.box(
      at(x, y, z, yaw),
      room + ".return" + i,
      "course",
      "rib",
      0,
      w / u,
      0,
      h / u,
      -c.masonry,
      0,
      true,
    );
  }
  if (room !== "basins") return;
  // The bridge carries two independent flights on either side of its
  // landing. Their stone edges are not alternative travel lanes.
  for (const [i, [x, z, y, yaw]] of [
    [4740, -536, -100, 0],
    [4740, -12, -100, 0],
    [4132, -536, 32, 0],
    [4132, -12, 32, 0],
    [3884, -1476, -100, 0],
    [3884, -1172, -100, 0],
    [3884, 832, -100, 0],
    [3520, -1136, 32, 90],
    [3484, 540, 32, -90],
  ].entries()) {
    cheek(
      k,
      at(Number(x), Number(y) - 8, Number(z) + (yaw === 0 ? 36 : 0), Number(yaw)),
      "waterflight" + i,
      484 / u,
      164 / u,
      8 / u,
      36 / u,
    );
  }
}
