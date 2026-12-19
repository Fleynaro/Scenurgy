import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { dial as instrument, panelFrame } from "../../shared/instrument-face";
import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mid, mul, radians, up } from "../../shared/sheet-metal";
import { redFiveStation } from "./live-cockpit";
import { cabin, type Frame } from "./frames";
import type { XWingControls } from "./parameters";
import { mix, sides, slab, type Put } from "./surfaces";
import type { Finish } from "./identity";

/** @param p - Fixed canopy pose and gauge. @param f - Assembly. @param put - Part sink.
 * @param quality - Camera-independent geometry budget on nearby fitted stations.
 * The far representation retains the well and transparencies but never
 * executes the control bank emitters. The front glass spans the centreline. */
export function cockpit(p: XWingControls, f: Frame, put: Put, quality: GalleryGeometryQuality) {
  const fine = quality === "ultra",
    enhanced = fine || quality === "high";
  const { point } = f,
    { move, rotate, pivot, seat } = cabin(p, f),
    g = (0.029 * p.frame) / 100;
  const corners = (side: number) =>
    [
      move(point(0.554 * side, 0.48, -0.8)),
      move(point(0.408 * side, 1.14, -1.02)),
      move(point(0.408 * side, 1.14, -0.088)),
      move(point(0.554 * side, 0.48, 1.18)),
    ] as const;
  const [, b, c, d] = corners(-1),
    [, l, m, n] = corners(1);
  put("canopy", "hood", "body", pivot, "plate", (s) => {
    const normal = rotate(up);
    s.sheet(normal, b, c, m, l);
    s.sheet(mul(normal, -1), b, c, m, l);
  });
  put("canopy.front", "glass", "canopy", mid(c, n), "glass", (s) => {
    s.sheet(rotate(up), c, d, n, m);
  });
  // Filleted square-section steel bars would cost more than these short,
  // dark tubular seals. Their exact axes coincide with the glazing boundary.
  const bar = (id: string, from: Vec3, to: Vec3, r = g) => {
    put("canopy." + id, "strut", "canopy", mid(from, to), "rim", (s) => {
      s.tube(
        from,
        to,
        r,
        r,
        s.n(!p.interior ? 9 : fine ? 24 : enhanced ? 16 : quality === "eco" ? 6 : 9, 6, 4),
      );
    });
  };
  bar("pivot", b, l, g * 1.39);
  bar("arch", c, m, g * 1.41);
  bar("frontSeal", d, n, 0.82 * g);
  // The lower rear cross-seal belongs to the fixed coaming. Rotating it
  // with the canopy would sweep a bar through the occupant's headrest.
  put("coaming.rearSeal", "seal", "coaming", point(0, 0.48, -0.8), "rim", (s) => {
    s.tube(point(-0.554, 0.48, -0.8), point(0.554, 0.48, -0.8), g, g, s.n(9, 6, 4));
  });
  for (const side of sides) {
    const name = side < 0 ? "left" : "right",
      [sill, rear, bow, tip] = corners(side);
    const crossA = mix(sill, tip, 0.235),
      crossB = mix(rear, bow, 0.314);
    put("canopy." + name + ".rear", "glass", "canopy", mid(sill, crossB), "glass", (s) => {
      s.sheet(mul(across, side), sill, rear, crossB, crossA);
    });
    put("canopy." + name + ".side", "glass", "canopy", mid(crossA, bow), "glass", (s) => {
      s.sheet(mul(across, side), crossA, crossB, bow, tip);
    });
    bar(name + ".sill", sill, tip);
    bar(name + ".aft", sill, rear, g * 1.26);
    bar(name + ".forward", bow, tip, g * 1.28);
    bar(name + ".web", crossA, crossB, g * 0.74);
    bar(name + ".rail", rear, bow);
    const sideCentre = point(side * 0.55, 0.475, 0.19);
    put("bath." + name, "seal", "bath", sideCentre, "rim", (s) => {
      s.box(sideCentre, [0.039, 0.034, 1.99]);
    });
  }
  // Real inward walls and a bottom hide the underside at all lid angles.
  // Nothing closes the top when the canopy is lifted.
  put("bath", "bath", "body", point(0, -0.39, 0.19), "black", (s) => {
    const a = point(-0.554, 0.48, -0.8),
      b = point(0.554, 0.48, -0.8),
      c = point(0.554, 0.48, 1.18),
      d = point(-0.554, 0.48, 1.18);
    const below = (v: Vec3) => add(v, [0, -0.879, 0]);
    s.sheet(up, below(a), below(b), below(c), below(d));
    s.sheet(across, a, d, below(d), below(a));
    s.sheet(mul(across, -1), b, c, below(c), below(b));
    s.sheet(front, a, b, below(b), below(a));
    s.sheet(mul(front, -1), c, d, below(d), below(c));
  });
  if (!p.interior) return;
  const lean = -radians(p.backrest);
  const backAt = (rise: number) => add(seat, [0, rise, -0.205 + rise * Math.tan(lean)]);
  put(
    "pilot",
    "chair",
    "bath",
    seat,
    "seat",
    (s) => {
      s.box(add(seat, [0, -0.061, 0]), [0.494, 0.122, 0.505]);
      s.box(add(seat, [0, -0.231, 0]), [0.334, 0.263, 0.386]);
    },
    1,
  );
  put(
    "pilot.back",
    "back",
    "pilot",
    backAt(0.291),
    "seat",
    (s) => {
      s.box(backAt(0.291), [0.486, 0.62, 0.104], lean);
    },
    1,
  );
  put(
    "pilot.head",
    "head",
    "pilot",
    backAt(0.736),
    "seat",
    (s) => {
      s.box(backAt(0.736), [0.338, 0.286, 0.123], lean);
    },
    1,
  );
  for (const side of sides) {
    const bolster = add(backAt(0.286), [side * 0.228, 0, 0.044]);
    put(
      side < 0 ? "pilot.left" : "pilot.right",
      "back",
      "pilot",
      bolster,
      "rim",
      (s) => {
        s.box(bolster, [0.056, 0.56, 0.138], lean);
        s.box(add(seat, [side * 0.244, 0.023, 0.031]), [0.063, 0.084, 0.477]);
      },
      1,
    );
  }
  if (!p.detailedCockpit) {
    put(
      "pilot.stick",
      "stick",
      "bath",
      point(0, -0.126, 0.351),
      "iron",
      (s) => {
        s.tube(point(0, -0.4, 0.407), point(0, 0.092, 0.306), 0.044, 0.03, 10);
        s.box(point(0, 0.094, 0.309), [0.076, 0.184, 0.089], -0.19);
        s.box(point(0, 0.164, 0.29), [0.105, 0.068, 0.125], -0.19);
      },
      1,
    );
    put(
      "pilot.key",
      "switch",
      "pilot.stick",
      point(0, 0.2, 0.288),
      "amber",
      (s) => {
        s.tube(point(0, 0.197, 0.288), point(0, 0.214, 0.288), 0.022, 0.022, 10);
      },
      0,
    );
  }
  // The central pedestal and side kick plates give the console a real
  // structural back. They leave room between the instrument cheeks for
  // the control stick, and keep the footwell open around the pedals.
  put(
    "bath.panel",
    "console",
    "bath",
    point(0, 0.004, 1.149),
    "rim",
    (s) => {
      s.box(point(0, 0.004, 1.149), [0.448, 0.706, 0.061]);
      s.box(point(0, 0.411, 1.134), [0.512, 0.059, 0.074]);
    },
    1,
  );
  for (const side of sides) {
    const id = side < 0 ? "left" : "right";
    put(
      "bath." + id + ".rail",
      "panel",
      "bath",
      point(side * 0.509, -0.118, 0.15),
      "rim",
      (s) => {
        s.box(point(side * 0.507, -0.118, 0.15), [0.087, 0.538, 1.304]);
        s.box(point(side * 0.542, 0.235, 0.681), [0.036, 0.331, 0.645]);
      },
      1,
    );
    put(
      "bath." + id + ".pedal",
      "switch",
      "bath",
      point(side * 0.153, -0.266, 0.652),
      "iron",
      (s) => {
        s.box(point(side * 0.153, -0.266, 0.652), [0.118, 0.234, 0.074], 0.344);
      },
      0,
    );
  }
  if (p.detailedCockpit) return redFiveStation(f, put, quality);
  // Three adjacent, raked panels form an open U. A second, flatter pair
  // below the sills gives the pilot switches on either side of the cushion.
  bank("centre", point(0, 0.219, 0.927), 0, 0.207, 0.251, 0.37, put, quality);
  for (const side of sides) {
    const id = side < 0 ? "left" : "right";
    bank(id, point(0.34 * side, 0.169, 0.695), side * 0.99, 0.243, 0.201, 0.448, put, quality);
    bank(
      id + ".rail",
      point(0.429 * side, 0.077, 0.067),
      side * 1.51,
      0.374,
      0.108,
      1.1,
      put,
      quality,
    );
  }
}

/** @param id - Independent semantic address. @param centre - Face centre.
 * @param yaw - Inward angle. @param w - Half width. @param h - Half height.
 * @param tilt - Lean towards the nose (radians). @param put - Part sink.
 * @param quality - Presentation profile, no structural effects.
 * The plate normal always faces the pilot. Instruments project along this
 * normal instead of sharing the face's Z, so changing the angle cannot bury
 * one side of a display. Use separate optical slots for the lit pixels. */
function bank(
  id: string,
  centre: Vec3,
  yaw: number,
  w: number,
  h: number,
  tilt: number,
  put: Put,
  quality: GalleryGeometryQuality,
) {
  const fine = quality === "ultra",
    enhanced = fine || quality === "high";
  const name = "panel." + id;
  const u: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)],
    depth: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const v = add(mul(depth, Math.sin(tilt)), mul(up, Math.cos(tilt)));
  const n = add(mul(depth, -Math.cos(tilt)), mul(up, Math.sin(tilt)));
  // The same local coordinate system follows both the bezel and its tiny
  // detail. Optical slots remain separate from the metal, including when
  // the brightness control is at zero.
  const frame = enhanced ? panelFrame(centre, add(centre, n), v) : undefined;
  // Coordinates in fractions of the local half-extent; depth stays metric.
  const item = (
    suffix: string,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    coat: Finish,
    role: "console" | "bezel" | "switch" | "screen",
    through: 0 | 1,
  ) => {
    const position = add(centre, add(add(mul(u, w * x), mul(v, h * y)), mul(n, z)));
    put(
      name + suffix,
      role,
      suffix ? name : "bath",
      position,
      coat,
      (s) => {
        slab(s, position, mul(u, w * dx), mul(v, h * dy), mul(n, dz));
        if (!frame) return;
        // Along a right-handed panel x follows -u; the backplate's dark
        // finish is intentionally not used for the engraved index strokes.
        const strip = (a: number, b: number, width: number, height: number) => {
          frame.strip(s, -(x + a) * w, (y + b) * h, z + dz + 0.0006, width * w, height * h);
        };
        if (suffix === ".horizon") {
          // Paired, graduated rulers fit inside the adjacent cyan display.
          const ticks = fine ? 10 : 6;
          for (const side of sides) {
            strip(side * 0.294, 0, 0.009, 0.54);
            for (let j = -ticks / 2; j <= ticks / 2; j++)
              strip(side * 0.263, (j * 0.5) / ticks, j % 2 === 0 ? 0.046 : 0.021, 0.008);
          }
          if (fine) {
            for (const side of sides) {
              strip(side * 0.096, 0.188, 0.1, 0.009);
              strip(side * 0.046, 0.147, 0.009, 0.09);
            }
          }
        } else if (suffix === ".readout") {
          // Small die-cast rails around the secondary panel, slightly
          // proud of its glazing. Keep the readout surface and all of its
          // child lamps separate under picking and the lighting controls.
          for (const sign of sides)
            slab(
              s,
              add(position, add(mul(v, h * 0.378 * sign), mul(n, 0.012))),
              mul(u, w * 0.475),
              mul(v, h * 0.019),
              mul(n, 0.01),
            );
        } else if (suffix.startsWith(".level")) {
          strip(0, -0.095, 0.028, 0.135);
          if (fine) strip(0, -0.211, 0.051, 0.013);
        } else if (suffix.startsWith(".readout")) {
          strip(dx + 0.057, 0, 0.016, 0.027);
          if (fine) strip(dx + 0.081, 0, 0.009, 0.027);
        } else if (suffix === "" && tilt < 0.9) {
          // Chamfered edge and four retainers in the existing rim range.
          for (const side of sides) {
            slab(
              s,
              add(centre, add(mul(u, 0.96 * w * side), mul(n, 0.003))),
              mul(u, 0.016 * w),
              mul(v, h * 0.94),
              mul(n, 0.008),
            );
            for (const sign of sides) {
              const boss = add(centre, add(mul(u, 0.866 * w * side), mul(v, 0.864 * h * sign)));
              s.tube(
                add(boss, mul(n, 0.007)),
                add(boss, mul(n, 0.017)),
                0.009,
                0.007,
                fine ? 12 : 8,
              );
            }
          }
        } else if (suffix === ".grip" && fine) {
          for (let k = -4; k <= 4; k++) {
            const ridge = add(position, add(mul(v, 0.012 * k), mul(n, dz)));
            s.tube(add(ridge, mul(u, -w * dx)), add(ridge, mul(u, w * dx)), 0.003, 0.003, 6, false);
          }
        }
      },
      through,
    );
  };
  item("", 0, 0, -0.048, 1, 1, 0.048, "rim", "console", 1);
  item(".bezel", 0, 0, 0.003, 0.94, 0.923, 0.004, "black", "bezel", 1);

  // Normalized indicator positions are shared between the real controls
  // and the bezel. A dark gauge face fronts the mount; a narrow luminous
  // arc and a physical needle read differently from the status LEDs.
  const dial = (suffix: string, x: number, y: number, r: number, t: number) => {
    const pos = add(centre, add(mul(u, w * x), mul(v, h * y)));
    if (enhanced) {
      // The four tiny auxiliary selectors consume fewer radial stations
      // than the large cluster; the same face tooling fits both airframes.
      const segments = r < 0.024 ? (fine ? 20 : 12) : fine ? 32 : 20;
      const face = instrument(
        add(pos, mul(n, 0.007)),
        add(pos, mul(n, 0.029)),
        r,
        0.19 + t * 0.226,
        segments,
        "needle",
      );
      put(
        name + suffix,
        "bezel",
        name,
        pos,
        "plate",
        (m) => {
          face.casing(m);
          face.scale(m);
        },
        0,
      );
      put(name + suffix + ".face", "screen", name + suffix, pos, "black", face.plate, 0);
      put(name + suffix + ".needle", "screen", name + suffix, pos, "amber", face.light, 0);
      return;
    }
    const sectors = quality === "eco" ? 8 : 16;
    put(
      name + suffix,
      "bezel",
      name,
      pos,
      "plate",
      (s) => {
        s.tube(add(pos, mul(n, 0.008)), add(pos, mul(n, 0.021)), r, r, sectors);
      },
      0,
    );
    put(
      name + suffix + ".face",
      "screen",
      name + suffix,
      pos,
      "black",
      (s) => {
        s.tube(add(pos, mul(n, 0.021)), add(pos, mul(n, 0.024)), r * 0.876, r * 0.876, sectors);
      },
      0,
    );
    put(
      name + suffix + ".needle",
      "screen",
      name + suffix,
      pos,
      "amber",
      (s) => {
        const hub = add(pos, mul(n, 0.026));
        const dir = add(mul(u, Math.cos(t)), mul(v, Math.sin(t)));
        s.tube(hub, add(hub, mul(dir, 0.692 * r)), 0.0024, 0.0016, 5);
      },
      0,
    );
  };
  if (yaw === 0) {
    // Two separate panes: a cyan horizon and a stack of amber status bars.
    for (const sign of sides) {
      const x = 0.41 * sign,
        tag = sign < 0 ? ".a" : ".b";
      item(tag + ".rim", x, 0.224, 0.011, 0.387, 0.405, 0.006, "iron", "bezel", 1);
      item(tag + ".lcd", x, 0.226, 0.018, 0.342, 0.352, 0.005, "black", "screen", 1);
      if (sign < 0) {
        item(".horizon", x, 0.219, 0.026, 0.225, 0.009, 0.0015, "cyan", "screen", 0);
        for (let i = 0; i < 5; i++)
          item(
            ".pitch" + String(i),
            x,
            0.046 + i * 0.085,
            0.028,
            0.05 + (i % 2) * 0.042,
            0.007,
            0.0015,
            "cyan",
            "screen",
            0,
          );
      } else
        for (let i = 0; i < 6; i++) {
          const width = 0.116 + 0.065 * Math.cos(i * 1.74);
          item(
            ".readout" + String(i),
            x - 0.192 + width,
            0.032 + i * 0.072,
            0.025,
            width,
            0.015,
            0.0018,
            i === 1 ? "amber" : "plate",
            "screen",
            0,
          );
        }
    }
    dial(".gauge", -0.363, -0.53, 0.056, 0.46);
    dial(".trim", 0.369, -0.53, 0.049, 2.15);
  } else if (tilt < 0.9) {
    // Sides deliberately have distinct control populations, not a mirrored
    // copy of the central display. Dial housings remain separate pick targets.
    if (yaw < 0) {
      dial(".pressure", -0.43, 0.182, 0.071, 1.11);
      dial(".balance", 0.192, 0.241, 0.046, 2.78);
      for (let j = 0; j < 7; j++)
        item(
          ".meter" + String(j),
          0.645,
          0.556 - 0.134 * j,
          0.016,
          0.059,
          0.033,
          0.009,
          j > 4 ? "rim" : "amber",
          "screen",
          0,
        );
    } else {
      item(".glass", 0.065, 0.165, 0.014, 0.535, 0.46, 0.008, "iron", "bezel", 1);
      item(".readout", 0.065, 0.165, 0.026, 0.475, 0.396, 0.006, "black", "screen", 1);
      for (let j = 0; j < 7; j++)
        item(
          ".level" + String(j),
          -0.263 + 0.11 * j,
          0.168 + 0.112 * Math.sin(j * 1.27),
          0.034,
          0.034,
          0.018,
          0.0018,
          "cyan",
          "screen",
          0,
        );
      for (let j = 0; j < 4; j++)
        dial(".rotary" + String(j), -0.71, 0.48 - 0.267 * j, 0.019, j * 0.645);
    }
    for (let j = 0; j < 6; j++)
      item(
        ".key" + String(j),
        (j - 2.5) * 0.261,
        -0.628,
        0.02,
        0.078,
        0.081,
        0.012,
        j === 1 ? "redLight" : j === 3 ? "amber" : "rim",
        "switch",
        0,
      );
  } else {
    // A long travel slot with a raised throttle grip on the lower rails.
    item(".rail", -0.33, 0.008, 0.018, 0.432, 0.135, 0.008, "iron", "bezel", 1);
    item(".grip", -0.328, 0.008, 0.048, 0.085, 0.568, 0.029, "rim", "switch", 1);
    for (let j = 0; j < 3; j++)
      item(
        ".key" + String(j),
        0.274 + j * 0.201,
        0.08,
        0.025,
        0.063,
        0.31,
        0.018,
        j === 1 ? "redLight" : "plate",
        "switch",
        0,
      );
  }
  for (let j = 0; j < 8; j++)
    item(
      ".relay" + String(j),
      (j - 3.5) * 0.207,
      0.771,
      0.014,
      0.056,
      0.043,
      0.007,
      j % 5 === 1 ? "cyan" : "rim",
      "switch",
      0,
    );
}
