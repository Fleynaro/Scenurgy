import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { cross } from "../../shared/sheet-metal";
import { liveReconPanel } from "./live-recon-panel";
import { dial } from "../../shared/instrument-face";
import { annunciator, coaming, crewDisplay, grip, indicators } from "./crew-trim";
import type { Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub, up, front } from "../../shared/sheet-metal";
import { block, pipe, sides, type Frame, type Station, type Put } from "./frame";
import type { Arc170Controls } from "./parameters";

/** A series of elliptical arches, tapering into separate fixed sills. The aft
 * blister faces back but is a service enclosure, not a third crew position.
 * @param p - Pigment-independent rail gauge and dome rise.
 * @param f - Local drawing frame. @param put - Append-only occurrence list.
 * @param s - Omit to draw the fixed rear enclosure.
 * @param quality - Refine the near crew glazing, not the fixed service dome. */
export function greenhouse(
  p: Arc170Controls,
  f: Frame,
  put: Put,
  s?: Station,
  quality: GalleryGeometryQuality = "standard",
) {
  const refine = quality === "high" || quality === "ultra",
    fine = quality === "ultra";
  const { at } = f,
    id = s?.id ?? "utility",
    y = s?.y ?? 0.78,
    z = s?.z ?? -4.08,
    half = s?.half ?? 0.99,
    facing = s ? 1 : -1,
    move = s?.move ?? ((v: Vec3) => v),
    turn = s?.turn ?? ((v: Vec3) => v),
    g = p.frame * 0.00036;
  // z fraction, beam, height. End arches retain real finite area and glass.
  const profile = [
    [-1, 0.714, 0.5],
    [-0.75, 0.75, 0.67],
    [-0.31, 0.75, 0.79],
    [0.04, 0.748, 0.777],
    [0.44, 0.705, 0.637],
    [0.75, 0.578, 0.408],
    [0.93, 0.34, 0.216],
    [1, 0.17, 0.098],
  ] as const;
  const point = (i: number, t: number) => {
    const [q, b, r] = profile[i] ?? profile[0];
    return move(at(b * Math.cos(t), y + ((r * p.dome) / 100) * Math.sin(t), z + facing * q * half));
  };
  const base = id + ".hood",
    last = profile.length - 1;
  // Paired skin faces keep the overhead view through glazing from either
  // side of the cockpit without needing global two-sided materials.
  put(base, s ? "pane" : "blister", "keel", move(at(0, y + 0.4, z)), "glass", (m) => {
    const count = m.n(fine ? 40 : refine ? 24 : quality === "eco" ? 10 : 16, 10, 6);
    for (let j = 0; j < count; j++) {
      const a = (Math.PI * j) / count,
        b = (Math.PI * (j + 1)) / count,
        outward = turn([Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0]);
      for (const sign of sides) {
        for (let i = 0; i < last; i++) {
          const p0 = point(i, a),
            p1 = point(i, b),
            p2 = point(i + 1, b),
            p3 = point(i + 1, a);
          // Derivatives along the elliptical bow and the section stack.
          // The cross product is in the already-rotated frame: directions
          // follow the opening hood and both sides meet at the same seam.
          // At end stations use a one-sided tangent, never the flat cap.
          const smooth = (v: Vec3) => {
            const row = v === p0 || v === p1 ? i : i + 1;
            const angle = v === p0 || v === p3 ? a : b;
            const tangent = sub(point(row, angle + 0.01), point(row, angle - 0.01));
            const along = sub(
              point(Math.min(row + 1, last), angle),
              point(Math.max(row - 1, 0), angle),
            );
            return mul(cross(tangent, along), sign * facing);
          };
          m.sheet(mul(outward, sign), p0, p1, p2, p3, refine ? smooth : undefined);
        }
        for (const i of [0, last])
          m.sheet(
            mul(front, facing * sign * (i === 0 ? -1 : 1)),
            mid(point(i, 0), point(i, Math.PI)),
            point(i, a),
            point(i, b),
          );
      }
    }
  });
  // Cross bows and stringers use exactly the glazing stations so the hood
  // cannot lose its seals when edited. Bow interiors are visible overhead.
  for (const i of [0, 2, last])
    put(base + ".arch" + String(i), "frame", base, point(i, Math.PI / 2), "cast", (m) => {
      const n = m.n(fine ? 32 : refine ? 20 : quality === "eco" ? 10 : 14, 9, 6);
      for (let j = 0; j < n; j++)
        m.tube(
          point(i, (Math.PI * j) / n),
          point(i, (Math.PI * (j + 1)) / n),
          g,
          g,
          m.n(6, 5, 4),
          false,
        );
    });
  for (const d of sides) {
    const suffix = d < 0 ? "left" : "right",
      t = d < 0 ? Math.PI : 0;
    put(base + "." + suffix, "gasket", base, point(3, t), "cast", (m) => {
      for (let i = 0; i < last; i++)
        m.tube(point(i, t), point(i + 1, t), g * 1.4, g * 1.4, m.n(8, 6, 4), false);
    });
    const angle = t + d * 0.47;
    put(
      base + "." + suffix + "Rail",
      "frame",
      base,
      point(2, angle),
      "cast",
      (m) => {
        for (let i = 0; i < 5; i++)
          m.tube(point(i, angle), point(i + 1, angle), g * 0.71, g * 0.71, m.n(7, 5, 4), false);
      },
      1,
    );
    // Permanent gussets fill the exterior crescent. Nothing spans the crew opening.
    put(id + ".sill." + suffix, "frame", "keel", at(d * 0.81, y, z), "ivory", (m) => {
      for (let i = 0; i < last; i++) {
        const profilePoint = (index: number, extent?: number) => {
          const [q, b] = profile[index] ?? profile[0];
          return at(d * (extent ?? b), y, z + q * facing * half);
        };
        m.sheet(
          up,
          profilePoint(i),
          profilePoint(i + 1),
          profilePoint(i + 1, 0.87),
          profilePoint(i, 0.87),
        );
      }
    });
  }
  if (s)
    pipe(
      put,
      id + ".hinge",
      "hinge",
      "keel",
      "steel",
      add(s.pivot, [0, 0, -half * 0.85]),
      add(s.pivot, [0, 0, half * 0.52]),
      0.055,
    );
  else {
    // Optical equipment under the rear window, deliberately no third pad.
    block(
      put,
      "utility.tray",
      "module",
      "keel",
      "graphite",
      at(0, y - 0.035, z),
      [1.57, 0.067, 2.02],
    );
    for (const d of sides)
      block(
        put,
        "utility.scanner" + String(d + 1),
        "instrument",
        "utility.tray",
        "shell",
        at(d * 0.23, y + 0.112, z + 0.22),
        [0.38, 0.225, 0.8],
        1,
      );
  }
}

/** Distinct empty seats on independent rails. The front crew member has a
 * central stick, the second has a broad chart screen and an encoder wheel.
 * @param p - Interior detailing and finish controls. @param f - Common frame.
 * @param put - Occurrence writer. @param s - Crew position, never a character.
 * @param quality - Near visual fidelity, untouched by texture resolution. */
export function furniture(
  p: Arc170Controls,
  f: Frame,
  put: Put,
  s: Station,
  quality: GalleryGeometryQuality,
) {
  const close = quality === "high" || quality === "ultra",
    fine = quality === "ultra";
  const { at } = f,
    { id, y, z, seat } = s,
    pilot = id === "pilot",
    live = !!p.detailedCockpit && pilot,
    pad = id + ".pad",
    consoleId = id + ".console",
    plane = z + 0.63;
  const local = (x: number, y: number, z: number) => add(seat, [x, y, z]);
  block(
    put,
    id + ".plinth",
    "bath",
    id + ".floor",
    "steel",
    local(0, -0.245, 0),
    [0.49, 0.32, 0.49],
    1,
  );
  if (live) {
    // At full forward rail travel the column swings between the pilot's knees. The installed pad has
    // separate forward thigh bolsters, not a solid rectangle filling the mechanism's sweep.
    put(
      pad,
      "seat",
      id + ".plinth",
      local(0, -0.075, 0),
      "pad",
      (m) => {
        m.box(local(0, -0.075, -0.105), [0.66, 0.15, 0.4]);
        for (const side of sides) m.box(local(side * 0.289, -0.075, 0.2), [0.082, 0.15, 0.21]);
      },
      1,
    );
  } else block(put, pad, "seat", id + ".plinth", "pad", local(0, -0.075, 0), [0.66, 0.15, 0.61], 1);
  block(
    put,
    id + ".back",
    "cushion",
    pad,
    "pad",
    local(0, 0.35, -0.365),
    [0.631, 0.8, 0.144],
    1,
    -0.124,
  );
  block(
    put,
    id + ".head",
    "cushion",
    pad,
    "pad",
    local(0, 0.821, -0.401),
    [0.395, 0.181, 0.161],
    1,
  );
  for (let i = 0; i < 6; i++)
    block(
      put,
      id + ".fold" + String(i),
      "cushion",
      pad,
      "pad",
      local(0, 0.091 + i * 0.106, -0.25 - i * 0.013),
      [0.553, 0.083, 0.041],
      0,
      -0.124,
    );
  block(
    put,
    consoleId,
    "panel",
    id + ".floor",
    "graphite",
    at(0, y - 0.258, plane),
    [1.018, 0.61, 0.286],
    1,
    0.14,
  );
  block(
    put,
    consoleId + ".brow",
    "frame",
    consoleId,
    "cast",
    at(0, y + 0.066, plane),
    [1.06, 0.057, 0.401],
    1,
  );
  // Dark visor, inset vents and raised fasteners read from the actual eye
  // position without a painted bitmap or a light map. All millimetre-scale
  // relief disappears at the next representation to avoid subpixel shimmer.
  block(
    put,
    consoleId + ".visor",
    "frame",
    consoleId,
    "graphite",
    at(0, y + 0.063, plane - 0.199),
    [1.016, 0.048, 0.037],
    0,
  );
  put(
    consoleId + ".vents",
    "vent",
    consoleId,
    at(0, y + 0.098, plane),
    "graphite",
    (m) => {
      if (close) coaming(m, at(0, y + 0.0945, plane), fine);
      else
        for (const d of sides)
          for (let j = 0; j < 7; j++)
            m.box(at(d * (0.282 + j * 0.028), y + 0.095, plane), [0.014, 0.004, 0.242]);
    },
    0,
  );
  const width = pilot ? 0.345 : 0.624;
  if (live) liveReconPanel(put, f, s, close, fine);
  else if (close) crewDisplay(put, id, at(0, y - 0.11, plane - 0.163), width, pilot, fine);
  else {
    block(
      put,
      id + ".monitor",
      "instrument",
      consoleId,
      "dark",
      at(0, y - 0.11, plane - 0.163),
      [width + 0.053, 0.269, 0.049],
      1,
      0.14,
    );
    block(
      put,
      id + ".display",
      "instrument",
      id + ".monitor",
      "display",
      at(0, y - 0.11, plane - 0.192),
      [width, 0.209, 0.018],
      1,
      0.14,
    );
    // Physically raised interruptions, not bright rectangles baked on the panel.
    put(
      id + ".grid",
      "instrument",
      id + ".display",
      at(0, y - 0.12, plane - 0.204),
      "graphite",
      (m) => {
        for (let j = 0; j < 4; j++)
          m.box(
            at(0, y - 0.175 + j * 0.041, plane - 0.217 + j * 0.0058),
            [width * 0.96, 0.004, 0.006],
            0.14,
          );
        for (const d of sides)
          m.box(at(d * width * 0.235, y - 0.11, plane - 0.21), [0.004, 0.193, 0.007], 0.14);
      },
      0,
    );
  }
  for (const d of sides) {
    const key = id + (d < 0 ? ".port" : ".starboard");
    pipe(
      put,
      key + ".belt",
      "restraint",
      pad,
      "shell",
      local(d * 0.224, 0.71, -0.289),
      local(d * 0.142, 0.035, -0.152),
      0.034,
      0,
    );
    block(
      put,
      key + ".buckle",
      "restraint",
      pad,
      "steel",
      local(d * 0.14, 0.037, -0.153),
      [0.096, 0.071, 0.108],
      0,
    );
    block(
      put,
      key + ".cheek",
      "cushion",
      pad,
      "dark",
      local(d * 0.348, 0.024, 0.001),
      [0.092, 0.169, 0.59],
      1,
    );
    block(
      put,
      key + ".bank",
      "panel",
      id + ".floor",
      "graphite",
      at(d * 0.575, y - 0.45, z - 0.12),
      [0.28, 0.55, 1.27],
      1,
    );
    block(
      put,
      key + ".switches",
      "panel",
      key + ".bank",
      "shell",
      at(d * 0.56, y - 0.166, z),
      [0.231, 0.023, 0.903],
      0,
    );
    for (let i = 0; i < p.switches; i++) {
      // Leave space for the actual port engine quadrant, rather than burying it in spare switches.
      if (live && d < 0 && i > 0) continue;
      const c = at(d * 0.56, y - 0.139, z - 0.362 + (i * 0.733) / (p.switches - 1));
      block(
        put,
        key + ".bezel" + String(i),
        "gasket",
        key + ".bank",
        "graphite",
        add(c, [0, -0.011, 0]),
        [0.118, 0.014, 0.058],
        0,
      );
      pipe(
        put,
        key + ".knob" + String(i),
        "button",
        key + ".bank",
        "steel",
        add(c, [0.085 * d, -0.016, 0]),
        add(c, [0.085 * d, 0.012, 0]),
        0.017,
        0,
      );
      block(
        put,
        key + ".switch" + String(i),
        "button",
        key + ".bank",
        i % 4 === 0 ? "amber" : i % 3 === 0 ? "red" : "dark",
        c,
        [0.086, 0.029, 0.039],
        0,
      );
    }
    if (live) continue; // The recon CRT cassette owns the full forward width.
    const axis = d * (pilot ? 0.36 : 0.424);
    const base = at(axis, y - 0.132, plane - 0.156);
    if (close)
      put(
        key + ".statusBank",
        "panel",
        consoleId,
        base,
        "shell",
        (m) => {
          annunciator(m, base, pilot ? 0.24 : 0.138, d, pilot ? 0.05 : 0, fine);
        },
        0,
      );
    else
      block(
        put,
        key + ".statusBank",
        "panel",
        consoleId,
        "shell",
        at(axis, y - 0.132, plane - 0.156),
        [pilot ? 0.24 : 0.138, 0.259, 0.071],
        0,
        0.14,
      );
    // Only the pilot's narrower display leaves room for inner analogue dials.
    if (pilot) {
      const centre = at(d * 0.285, y - 0.119, plane - 0.198);
      if (close) {
        // Keep the same dark and steel owners. The needle and registration
        // marks are engraved steel, not an invented lighting channel.
        const meter = dial(
          add(centre, [0, -0.002, 0.012]),
          add(centre, [0, 0.004, -0.032]),
          0.057,
          d < 0 ? 0.69 : 0.35,
          fine ? 32 : 20,
          d < 0 ? "needle" : "levels",
        );
        put(
          key + ".gauge",
          "instrument",
          consoleId,
          add(centre, [0, 0, -0.0135]),
          "dark",
          meter.plate,
          0,
        );
        put(
          key + ".dial",
          "instrument",
          consoleId,
          centre,
          "steel",
          (m) => {
            meter.casing(m);
            meter.scale(m);
            meter.light(m);
          },
          0,
        );
      } else {
        pipe(
          put,
          key + ".gauge",
          "instrument",
          consoleId,
          "dark",
          centre,
          add(centre, [0, 0, -0.027]),
          0.057,
          0,
        );
        put(
          key + ".dial",
          "instrument",
          consoleId,
          centre,
          "steel",
          (m) => {
            m.ring(add(centre, [0, 0, -0.029]), up, [1, 0, 0], 0.051, 0.045, 16);
            m.box(add(centre, [0, 0.018, -0.033]), [0.007, 0.037, 0.006]);
          },
          0,
        );
      }
    }
    for (let j = 0; j < 3; j++) {
      const lamp = at(pilot ? d * 0.41 : axis, y - 0.065 - j * 0.066, plane - 0.195 - j * 0.009);
      if (close)
        put(
          key + ".status" + String(j),
          "lamp",
          consoleId,
          lamp,
          j === 0 ? "amber" : "red",
          (m) => {
            indicators(m, lamp, j, fine);
          },
          0,
        );
      else
        block(
          put,
          key + ".status" + String(j),
          "lamp",
          consoleId,
          j === 0 ? "amber" : "red",
          lamp,
          [0.061, 0.024, 0.036],
          0,
          0.14,
        );
    }
  }
  if (pilot) {
    // The working column stops below the CRT even at full combined pitch/yaw/roll.
    const handle = at(0, y - (live ? 0.37 : 0.253), z + (live ? 0.208 : 0.27));
    pipe(
      put,
      id + (live ? ".live.stick" : ".column"),
      "control",
      consoleId,
      "steel",
      at(0, y - (live ? 0.65 : 0.696), z + (live ? 0.258 : 0.313)),
      handle,
      0.032,
      1,
    );
    if (close)
      put(
        id + (live ? ".live.stick.grip" : ".grip"),
        "control",
        consoleId,
        add(handle, [0, 0.087, -0.02]),
        "dark",
        (m) => {
          grip(m, handle, fine);
        },
        1,
      );
    else
      pipe(
        put,
        id + (live ? ".live.stick.grip" : ".grip"),
        "control",
        consoleId,
        "dark",
        handle,
        add(handle, [0, 0.174, -0.04]),
        0.051,
        1,
      );
    block(
      put,
      id + (live ? ".live.stick.thumb" : ".thumb"),
      "button",
      consoleId,
      "red",
      add(handle, [0, 0.153, -0.089]),
      [0.037, 0.045, 0.017],
      0,
    );
  } else {
    const hub = at(0.207, y - 0.344, plane - 0.178);
    pipe(put, id + ".wheel", "control", consoleId, "steel", hub, sub(hub, [0, 0, 0.075]), 0.071, 1);
    pipe(
      put,
      id + ".dial",
      "control",
      consoleId,
      "dark",
      sub(hub, [0, 0, 0.074]),
      sub(hub, [0, 0, 0.089]),
      0.051,
      1,
    );
  }
}
