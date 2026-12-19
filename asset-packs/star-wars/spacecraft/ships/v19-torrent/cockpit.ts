import { torrentInstruments } from "./live-cockpit";
import type { Vec3 } from "@scenurgy/contracts";
import { dial, panelFrame } from "../../shared/instrument-face";
import { across, add, front, mul, up } from "../../shared/sheet-metal";
import { sides, name, sill, floor, pitch, type Frames, type Register, type Detail } from "./frames";
import { oriented, rollingTube, solid } from "./shapes";
import type { TorrentControls as P } from "./parameters";

/** @param p - Drawing; the crown and tint are independent edits.
 * @param f - Rear ridge pivot. @param put - Independent pane and seal owners.
 * @param quality - Sampling only. A continuous arch at every station rolls
 * down to the sill; its tangent gives coherent refraction between panels.
 * The moving rear arch has no lower crossbar through the pilot's neck. */
function glass(p: P, f: Frames, put: Register, quality: Detail) {
  const { move, turn, hinge } = f.canopy;
  const sample = (t: number, a: number) => {
    const w = 0.53 - 0.03 * t * t,
      h = (p.crown / 100) * (1 - 0.824 * t * t * t);
    const x = Math.sin(a),
      y = Math.cos(a);
    const v: Vec3 = [x * w, sill + h * y, -0.46 + t * 1.684];
    const nx = x / w,
      ny = y / h,
      nz = (0.06 * t * x * nx + (p.crown / 100) * 2.472 * t * t * y * ny) / 1.684;
    return { point: move(v), normal: turn([nx, ny, nz]) };
  };
  put("canopy", "hood", "aft", hinge, "rim", (shop) =>
    { rollingTube(
      shop,
      turn(front),
      add(hinge, mul(across, -0.198)),
      add(hinge, mul(across, 0.198)),
      0.042,
      0.042,
      shop.n(quality.radial / 2, 9, 6),
    ); },
  );
  // The rear cowl belongs to the opening hood. Leaving it bolted to the
  // fuselage would sweep the rear section of the glass right through it.
  for (const side of sides) {
    put(
      name(side) + ".spine",
      "fairing",
      "canopy",
      move([side * 0.294, 0.6, -0.909]),
      "plate",
      (shop) => {
        const rib = (z: number, x: number, top: number, base: number) =>
          [
            move([side * 0.038, base, z]),
            move([side * x, base, z]),
            move([side * (x - 0.092), top, z]),
            move([side * 0.038, top, z]),
          ] as const;
        solid(
          shop,
          rib(-1.466, 0.488, 0.817, 0.209),
          rib(-0.473, 0.535, sill + p.crown / 100 + 0.027, sill - 0.002),
        );
      },
    );
  }
  put("spine", "duct", "canopy", move([0, 0.619, -0.959]), "black", (shop) =>
    { oriented(shop, move([0, 0.624, -0.96]), [0.125, 0.611, 0.976], turn); },
  );
  put("canopy.glass", "glass", "canopy", sample(0.45, 0).point, "glass", (shop) => {
    const n = shop.n(quality.arch, 8, 6),
      m = shop.n(quality.arch / 2, 4, 3);
    const pt = (i: number, j: number) => sample(i / m, Math.PI * (j / n - 0.5));
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const a = pt(i, j),
          b = pt(i + 1, j),
          c = pt(i + 1, j + 1),
          d = pt(i, j + 1);
        shop.sheet(a.normal, a.point, b.point, c.point, d.point, (corner) =>
          corner === a.point
            ? a.normal
            : corner === b.point
              ? b.normal
              : corner === c.point
                ? c.normal
                : d.normal,
        );
      }
    for (let j = 0; j < n; j++)
      shop.sheet(turn(front), move([0, sill, 1.224]), pt(m, j).point, pt(m, j + 1).point);
  });
  for (const t of [0, 1]) {
    const id = t === 0 ? "canopy.arch" : "canopy.bow";
    put(id, "strut", "canopy", sample(t, 0).point, t === 0 ? "rim" : "hull", (shop) => {
      const n = shop.n(quality.arch, 8, 6),
        r = t === 0 ? 0.035 : 0.025;
      for (let j = 0; j < n; j++)
        rollingTube(
          shop,
          turn(front),
          sample(t, Math.PI * (j / n - 0.5)).point,
          sample(t, Math.PI * ((j + 1) / n - 0.5)).point,
          r,
          r,
          shop.n(quality.fine ? 10 : 7, 5, 4),
          false,
        );
    });
  }
  for (const side of sides) {
    const id = name(side),
      rail = (t: number) => sample(t, (side * Math.PI) / 2).point;
    put("canopy." + id, "seal", "canopy", rail(0.5), "plate", (shop) => {
      const n = shop.n(6, 3, 2);
      for (let i = 0; i < n; i++)
        rollingTube(
          shop,
          turn(up),
          rail(i / n),
          rail((i + 1) / n),
          0.025,
          0.025,
          shop.n(10, 6, 4),
          false,
        );
    });
    put("sill." + id, "seal", id + ".cheek", [side * 0.513, sill, 0.382], "black", (shop) =>
      { shop.box([side * 0.513, sill - 0.013, 0.382], [0.094, 0.032, 1.69]); },
    );
    put(
      "canopy." + id + ".catch",
      "hatch",
      "canopy." + id,
      rail(0.69),
      "gold",
      (shop) => {
        rollingTube(shop, turn(up), rail(0.639), rail(0.752), 0.033, 0.033, shop.n(10, 6, 4));
      },
      1,
    );
  }
}
/** @param p - User trim. @param f - Real seat pad reference. @param put - Owner sink.
 * @param d - Near budget. One seat moves as a unit while the deck and pedals
 * stay fixed. Hoops flank the pilot; their extent changes with the carriage. */
function seating(p: P, f: Frames, put: Register, d: Detail) {
  const seat = f.seat;
  const pos = (x: number, y: number, z: number) => add(seat, [x, y, z]);
  const back = (x: number, h: number, z = 0) => pos(x, h, -0.199 - 0.099 * h + z);
  put("bath", "deck", "keel", [0, floor, 0.382], "black", (shop) =>
    { shop.box([0, floor - 0.032, 0.382], [0.992, 0.064, 1.695]); },
  );
  put("pilot", "chair", "bath", seat, "seat", (shop) => {
    shop.box(pos(0, -0.056, 0.023), [0.481, 0.112, 0.476]);
    shop.box(back(0, 0.283), [0.472, 0.579, 0.098], -0.099);
  });
  put(
    "pilot.mount",
    "grip",
    "pilot",
    pos(0, -0.182, 0),
    "iron",
    (shop) => {
      const top = seat[1] - 0.108;
      shop.box([0, (top + floor) / 2, seat[2]], [0.345, top - floor, 0.332]);
      for (const side of sides)
        shop.box([side * 0.192, floor + 0.021, 0.047], [0.044, 0.041, 0.68]);
    },
    1,
  );
  put("pilot.head", "head", "pilot", back(0, 0.701), "seat", (shop) =>
    { shop.box(back(0, 0.701), [0.314, 0.269, 0.134], -0.099); },
  );
  put(
    "pilot.piping",
    "back",
    "pilot",
    back(0, 0.34),
    "rim",
    (shop) => {
      for (const side of sides) {
        shop.tube(
          back(side * 0.218, 0.008, 0.066),
          back(side * 0.197, 0.551, 0.056),
          0.042,
          0.036,
          shop.n(d.fine ? 12 : 8, 6, 4),
        );
        shop.tube(
          pos(side * 0.217, -0.011, -0.14),
          pos(side * 0.218, -0.019, 0.239),
          0.037,
          0.031,
          shop.n(d.fine ? 12 : 8, 6, 4),
        );
      }
      if (d.fine)
        for (let i = 0; i < 5; i++)
          shop.box(back(0, 0.096 + i * 0.094, 0.05), [0.312, 0.005, 0.009], -0.099);
    },
    1,
  );
  if (p.harness) {
    for (const side of sides) {
      const id = "pilot." + name(side) + ".strap";
      put(
        id,
        "harness",
        "pilot",
        back(side * 0.156, 0.391, 0.06),
        "black",
        (shop) => {
          shop.box(back(side * 0.158, 0.321, 0.063), [0.044, 0.493, 0.015], -0.099);
          shop.box(pos(side * 0.168, 0.014, -0.044), [0.053, 0.017, 0.171]);
        },
        1,
      );
      put(
        id + ".clasp",
        "harness",
        id,
        back(side * 0.156, 0.304, 0.074),
        "gold",
        (shop) => {
          shop.box(back(side * 0.156, 0.304, 0.074), [0.062, 0.041, 0.017], -0.099);
          shop.box(pos(side * 0.169, 0.028, 0.033), [0.072, 0.014, 0.036]);
        },
        0,
      );
    }
  }
  for (const side of sides) {
    const id = "bath." + name(side);
    put(id + ".pedal", "pedal", "bath", [side * 0.15, -0.364, 0.901], "iron", (shop) => {
      shop.box([side * 0.15, -0.364, 0.901], [0.158, 0.22, 0.048], 0.36);
      shop.box([side * 0.15, -0.461, 0.937], [0.061, 0.085, 0.069]);
    });
    put(
      id + ".tread",
      "panel",
      id + ".pedal",
      [side * 0.15, -0.364, 0.873],
      "rim",
      (shop) => {
        for (let j = -2; j <= 2; j++)
          shop.box(
            [side * 0.15, -0.352 + j * 0.031, 0.871 + j * 0.0117],
            [0.129, 0.01, 0.012],
            0.36,
          );
      },
      0,
    );
  }
}
/** @param p - Gauge and switch controls. @param put - Distinct mechanical
 * and lit owners. @param d - Instrument finishing budget. Incline the panel
 * toward the pilot eye and leave an uninterrupted sightline above the hood. */
function consoleBank(p: P, put: Register, d: Detail) {
  const origin: Vec3 = [0, 0.209, 0.873];
  const { at, turn } = pitch(origin, 0.401);
  const point = (x: number, y: number, z: number) => at([x, y, z]);
  put("dash", "console", "bath", origin, "black", (shop) => {
    oriented(shop, point(0, 0, 0.085), [0.878, 0.292, 0.173], turn);
    oriented(shop, point(0, 0.149, 0.025), [0.906, 0.027, 0.256], turn);
    for (const i of sides) shop.box([i * 0.401, -0.034, 1.036], [0.094, 0.626, 0.245]);
  });
  put(
    "dash.rim",
    "bezel",
    "dash",
    origin,
    "rim",
    (shop) => {
      for (const i of sides)
        oriented(shop, point(0.417 * i, 0, -0.006), [0.018, 0.267, 0.024], turn);
      for (const y of [-0.126, 0.128])
        oriented(shop, point(0, y, -0.008), [0.839, 0.013, 0.018], turn);
    },
    1,
  );
  const meters = [
    [-0.312, 0.071, 0.26, "needle"],
    [-0.157, 0.058, 0.71, "levels"],
    [0, 0.082, 0.44, "ladder"],
    [0.157, 0.058, 0.87, "needle"],
    [0.312, 0.071, 0.67, "levels"],
  ] as const;
  for (const [j, [x, r, b, mode]] of meters.entries()) {
    const id = "dash.dial" + String(j),
      base = point(x, 0.023, -0.002),
      tip = point(x, 0.023, -0.036);
    const gauge = dial(base, tip, r, b, d.ultra ? 32 : d.fine ? 24 : 12, mode);
    put(id, "valve", "dash", base, "rim", gauge.casing, 0);
    put(id + ".face", "screen", id, tip, "black", gauge.plate, 0);
    put(id + ".ticks", "bezel", id, tip, "hull", gauge.scale, 0);
    put(id + ".light", "screen", id, tip, j % 2 === 0 ? "cyan" : "amber", gauge.light, 0);
  }
  for (const side of sides) {
    const id = "panel." + name(side);
    const bus = side === -1 ? "amber" : "cyan";
    put(id, "console", "bath", [side * 0.392, 0.027, 0.25], "iron", (shop) => {
      shop.box([side * 0.41, -0.167, 0.274], [0.152, 0.549, 1.155]);
      shop.box([side * 0.385, 0.118, 0.532], [0.197, 0.045, 0.628]);
    });
    put(
      id + ".bank",
      "switch",
      id,
      [side * 0.387, 0.139, 0.66],
      "black",
      (shop) => {
        shop.box([side * 0.387, 0.14, 0.637], [0.155, 0.02, 0.337]);
        if (d.fine)
          for (let i = 0; i < p.switches; i++)
            for (let j = -1; j <= 1; j++)
              shop.box(
                [side * (0.387 + j * 0.045), 0.155, 0.51 + i * 0.048],
                [0.035, 0.014, 0.034],
              );
      },
      1,
    );
    put(
      id + ".rockers",
      "switch",
      id,
      [side * 0.387, 0.167, 0.636],
      bus,
      (shop) => {
        for (let i = 0; i < p.switches; i++)
          for (let j = -1; j <= 1; j++) {
            if ((i + 3 * j + side + 4) % 5 === 0) continue;
            shop.box(
              [side * (0.387 + j * 0.045), d.fine ? 0.164 : 0.155, 0.51 + i * 0.048],
              [0.023, 0.009, 0.014],
            );
          }
      },
      1,
    );
    put(
      id + ".lever",
      "stick",
      id,
      [side * 0.363, 0.212, 0.336],
      "black",
      (shop) => {
        shop.tube(
          [side * 0.364, 0.112, 0.329],
          [side * 0.36, 0.277, 0.375],
          0.032,
          0.024,
          shop.n(d.fine ? 12 : 8, 6, 4),
        );
        shop.tube(
          [side * 0.373, 0.268, 0.371],
          [side * 0.35, 0.312, 0.331],
          0.038,
          0.034,
          shop.n(d.fine ? 12 : 8, 6, 4),
        );
      },
      1,
    );
    put(
      id + ".cap",
      "switch",
      id + ".lever",
      [side * 0.349, 0.311, 0.328],
      bus,
      (shop) =>
        { shop.tube([side * 0.35, 0.312, 0.331], [side * 0.347, 0.323, 0.321], 0.018, 0.015, 10); },
      0,
    );
    put(id + ".repeat", "screen", "dash", point(side * 0.203, -0.082, -0.006), bus, (shop) => {
      const face = panelFrame(origin, point(0, 0, -0.023));
      for (let i = 0; i < 8; i++)
        face.strip(shop, side * (0.049 + 0.043 * i), -0.089, 0.005, 0.031, 0.014);
      if (d.fine)
        for (let i = 0; i < 9; i++)
          face.strip(shop, side * (0.03 + 0.043 * i), -0.108, 0.005, 0.015, 0.006);
    });
    put(
      id + ".keys",
      "switch",
      "dash",
      point(side * 0.216, -0.093, -0.009),
      "rim",
      (shop) => {
        for (let i = 0; i < 5; i++)
          oriented(
            shop,
            point(side * (0.073 + 0.067 * i), -0.16, 0.061),
            [0.052, 0.041, 0.061],
            turn,
          );
      },
      0,
    );
  }
  put(
    "dash.scope",
    "screen",
    "dash",
    point(0, 0.161, 0.06),
    "iron",
    (shop) => {
      oriented(shop, point(0, 0.168, 0.053), [0.136, 0.031, 0.11], turn);
      if (d.fine) {
        for (const i of sides)
          shop.tube(point(0.053 * i, 0.18, 0.082), point(0.053 * i, 0.223, 0.099), 0.013, 0.01, 8);
        if (d.ultra)
          for (let j = 0; j < 11; j++)
            oriented(shop, point((j - 5) * 0.011, 0.185, 0.034), [0.003, 0.005, 0.069], turn);
      }
    },
    0,
  );
}
/** @param p - Drawing. @param f - Surveyed frames. @param put - Fabrication registry.
 * @param d - Observer-only budget. */
export function cockpit(p: P, f: Frames, put: Register, d: Detail) {
  glass(p, f, put, d);
  seating(p, f, put, d);
  if (p.detailedCockpit) torrentInstruments(put, d);
  else consoleBank(p, put, d);
}
