import { Plane, aft, deck, overhead, oval, side, type LiftStock } from "../turbolifts/stock";
import type { ExpressTurboliftPlan } from "./plan";

/** @param m - Shared material/part writer for this particular installation.
 * @param p - Plane at lens centre, pointing into the shaft.
 * @param id - Stable per-course path, not a draw or triangle index.
 * @param radius - Visible diffuser radius, in metres.
 * @param colour - White side lanterns or blue datum lights on the rear spine.
 * The 25% collar and the rolled shoulder are real parts, not lights painted
 * onto one texture. Even the high collar fits in the minimum 20 cm car gap. */
function lantern(m: LiftStock, p: Plane, id: string, radius: number, colour: "white" | "cyan") {
  const n = m.lod === 0 ? 12 : m.lod === 1 ? 8 : 6;
  const lens = oval(radius, radius, n);
  // The outer two planes are less than 5 cm apart. At middle distance
  // they project to less than a pixel, so retain only the face and ring.
  const rim = id + ".rim";
  m.ownerPart(id, "luminaire");
  const outer = oval(radius * 1.25, radius * 1.25, n);
  if (m.lod === 0) {
    m.ring(p, rim, "shade", "frame", outer, outer, 0, 0.038);
    m.ring(p, rim, "shade", "bright", outer, lens, 0.038, 0.05);
  } else if (m.lod === 1) m.ring(p, rim, "shade", "frame", outer, lens, 0.05, 0.05);
  m.fill(p, id, "luminaire", colour, lens, 0.05);
}

/** @param m - Two-pass writer. @param s - Inward-facing plane at rail axis.
 * @param id - Front or rear guide in one specific well.
 * @param h - Uninterrupted rail length, pit to crown, metres.
 * The track is continuous. A narrow shiny running edge paired with a dark
 * return line produces long perspective cues looking down the empty span.
 * Its 14 cm reach stays outside the widest car, including at minimum spacing. */
function guide(m: LiftStock, s: Plane, id: string, h: number) {
  m.pad(s, id, "rail", "seam", 0.42, h, 0.048);
  m.pad(s.move(0, 0, 0.048), id + ".track", "rail", "plate", 0.156, h, 0.092);
  m.rect(s, id + ".track", "rail", "bright", 0, 0, 0.048, h, 0.142);
  if (m.lod === 0)
    for (const k of [-1, 1])
      m.rect(s, id + ".flange", "rail", "slate", k * 0.154, 0, 0.032, h, 0.05);
}

/** @param m - Writer whose peel state marks the whole wall for survey.
 * @param p - Solved unscaled deck interval.
 * @param wall - Interior side plane; local U runs along the depth.
 * @param id - Left or right wall in car order, unaffected by yaw.
 * @param d - Depth of this well, measured from the bay to the rear shell.
 * @param outside - Only skin the external faces visible from outside the bank.
 * Courses own sight markers by floor-relative index, so changing detail can
 * remove a marker's housing without changing the ID of the diffuser itself. */
function cheek(
  m: LiftStock,
  p: ExpressTurboliftPlan,
  wall: Plane,
  id: string,
  d: number,
  outside: boolean,
) {
  const { c, courses } = p;
  const height = p.crown - p.sill;
  const step = height / courses;
  const offset = c.guideInset * d;
  m.ownerPart(id, "wall");
  for (const half of [-1, 1]) {
    const track = id + (half < 0 ? ".a" : ".b");
    guide(m, wall.move(half * offset, 0), track, height);
    // The paired lines show the vertical direction even in a distant plan
    // view. They are outward-facing, not extra geometry spanning the car.
    if (outside) {
      const skin = new Plane(wall.p(half * offset, 0, -0.01), [-wall.u[0], 0, -wall.u[2]]);
      m.rect(skin, track + ".outer", "strip", "warm", 0, 0, 0.033, height * 0.996);
    }
  }
  // Panels clear the track's 21 cm shoulder by 4 cm on each side. At the
  // smallest permitted depth the exposed panel is still over a metre wide.
  const span = 2 * offset - 0.5;
  for (let i = 0; i < courses; i++) {
    const row = id + ".course." + String(i);
    const s = wall.move(0, (i + 0.5) * step - height / 2);
    const colour = (i + c.seed) % 4 === 0 ? "slate" : "frame";
    m.rect(s, row, "lining", colour, 0, 0, span, step - 0.053, 0.017);
    const lamp = s.move(0, step * 0.14, 0.021);
    if (m.lod !== 2) {
      m.rect(s, row + ".rib", "band", "plate", 0, -0.47 * step, d - 0.024, 0.072, 0.024);
      // A long recessed rib encloses the round white lens. Its interruption
      // by a thin vertical return reads as a lapped sheet, not a tiled grid.
      m.rect(s, row, "lining", "slate", 0, 0.06 * step, span * 0.61, step * 0.68, 0.02);
      m.rect(s, row, "lining", "seam", span * 0.35, 0, 0.033, step * 0.84, 0.021);
      if (m.lod === 0) {
        m.rect(s, row, "lining", "plate", -0.28 * span, step * 0.06, 0.018, step * 0.68, 0.022);
        for (const sign of [-1, 1])
          m.rect(
            s,
            row + ".vent",
            "vent",
            "seam",
            0,
            (-0.12 + sign * 0.014) * step,
            span * 0.39,
            0.036,
            0.023,
          );
      }
    }
    lantern(m, lamp, row + ".lamp", c.lampRadius, "white");
    // Keep the red comb clear of the lens even when the course is short.
    if (i % c.redCadence === 0) {
      const red = row + ".signal";
      const marker = s.move(-offset, -0.21 * step, 0.144);
      m.rect(marker, red, "gauge", "seam", 0, 0, 0.36, 0.61);
      for (const sign of [-1, 1])
        m.rect(marker, red + ".glass", "strip", "red", sign * 0.117, 0, 0.044, 0.44, 0.005);
      if (m.lod !== 2) m.rect(marker, red + ".glass", "strip", "red", 0, 0.12, 0.19, 0.044, 0.005);
    }
  }
}

/** @param m - Writer in the local +Z approach convention.
 * @param p - Checked placement and number of plate courses.
 * @param rear - Continuous plane at the back of one well.
 * @param id - Independently addressable back panel assembly.
 * The two flutes use a different rhythm from the side guides. Blue
 * markers are mounted in the central recess, not floating in free space. */
function spine(m: LiftStock, p: ExpressTurboliftPlan, rear: Plane, id: string) {
  const height = p.crown - p.sill;
  const pitch = height / p.courses;
  const width = p.pitch;
  m.rect(rear, id, "wall", "seam", 0, 0, width, height, 0, "both");
  for (const k of [-1, 1]) {
    const flank = id + (k === 1 ? ".right" : ".left");
    const rib = rear.move(k * width * 0.37, 0);
    m.pad(rib, flank, "rail", "frame", width * 0.08, height, 0.12);
    m.rect(rib, flank, "rail", "slate", 0, 0, 0.09, height, 0.123);
    if (m.lod === 0)
      m.rect(rib, flank + ".inlay", "rail", "plate", k * 0.066, 0, 0.018, height, 0.123);
  }
  for (let i = 0; i < p.courses; i++) {
    const row = id + ".course." + String(i);
    const s = rear.move(0, (i + 0.5) * pitch - height / 2);
    m.rect(s, row, "lining", "frame", 0, 0, width * 0.61, pitch - 0.051, 0.021);
    if (m.lod !== 2) {
      for (const sign of [-1, 1]) {
        m.rect(
          s,
          row,
          "lining",
          "slate",
          sign * width * 0.21,
          0,
          width * 0.175,
          pitch * 0.73,
          0.029,
        );
        m.rect(
          s,
          row,
          "lining",
          "slate",
          sign * width * 0.454,
          0,
          width * 0.08,
          pitch - 0.083,
          0.031,
        );
      }
      m.rect(s, row + ".lintel", "band", "plate", 0, pitch * 0.44, width * 0.64, 0.08, 0.036);
      if (m.lod === 0) {
        m.pad(
          s.move(0, -pitch * 0.174, 0.024),
          row + ".hatch",
          "panel",
          "seam",
          width * 0.184,
          pitch * 0.33,
          0.053,
        );
        m.rect(
          s,
          row + ".hatch",
          "panel",
          "frame",
          0,
          -pitch * 0.174,
          width * 0.171,
          pitch * 0.3,
          0.079,
        );
      }
    }
    if (i % p.c.blueCadence === 0) {
      const pod = row + ".locator";
      const socket = s.move(0, 0.19 * pitch, 0.022);
      m.pad(socket, pod, "shade", "seam", 0.74, 0.84, 0.07);
      lantern(m, socket.move(0, 0, 0.07), pod + ".lens", p.c.lampRadius * 0.83, "cyan");
      if (m.lod !== 2)
        for (const k of [-1, 1])
          m.rect(socket, pod + ".edge", "strip", "cyan", k * 0.275, 0, 0.029, 0.62, 0.071);
    }
  }
}

/** @param m - Existing turbolift jig, shared with both landing rooms.
 * @param p - Their exact plan, the single source of wall and door datums.
 * From low to high, the front skin is only pit, interdeck gap and crown.
 * DO NOT close either landing: the native hood, seal or car owns that
 * interval. Shared well partitions get one contact sheet, not coincident
 * overlapping collision triangles from both adjacent wells. */
export function expressWells(m: LiftStock, p: ExpressTurboliftPlan) {
  const { c } = p;
  const front = -c.lobbyDepth,
    back = -p.depth;
  const mid = (front + back) / 2,
    depth = front - back;
  const y = (p.sill + p.crown) / 2,
    h = p.crown - p.sill;
  m.ownerPart("shaft", "shaft");
  for (let i = 0; i < c.bays; i++) {
    const x = (i - (c.bays - 1) / 2) * p.pitch;
    const id = "shaft.well." + String(i + 1);
    m.ownerPart(id, "shaft");
    spine(m, p, new Plane([x, y, back]), id + ".spine");
    m.rect(deck([x, p.sill, mid]), id + ".pit", "cap", "frame", 0, 0, p.pitch, depth, 0, "both");
    m.peel = true;
    m.rect(
      overhead([x, p.crown, mid]),
      id + ".cap",
      "cap",
      "frame",
      0,
      0,
      p.pitch,
      depth,
      0,
      "both",
    );
    m.peel = false;
    for (const [suffix, from, to] of [
      ["skirt", p.sill, 0],
      ["trunk", p.height, c.deckRise],
      ["crown", c.deckRise + p.height, p.crown],
    ] as const) {
      const band = id + "." + suffix;
      const wall = aft([x, (from + to) / 2, front]);
      m.rect(wall, band, "wall", "frame", 0, 0, p.pitch, to - from, 0, "both");
      if (suffix === "trunk") {
        const count = Math.round((to - from) / c.panelPitch);
        const pitch = (to - from) / count;
        // A narrow pair of outer tracks traces the complete interdeck rise
        // on the ship cutaway. Use the reverse normal, not a light floating
        // in the interior of either lobby.
        for (const sign of [-1, 1]) {
          const trim = band + (sign < 0 ? ".port" : ".starboard");
          const edge = new Plane(wall.p(sign * 0.36 * p.pitch, 0, -0.008));
          m.rect(edge, trim, "rail", "seam", 0, 0, 0.21, to - from);
          m.rect(edge, trim + ".line", "strip", "warm", 0, 0, 0.028, to - from, 0.003);
        }
        for (let n = 0; n < count; n++) {
          const section = band + ".tile." + String(n);
          const r = wall.move(0, (n - (count - 1) / 2) * pitch);
          m.rect(r, section, "lining", "slate", 0, 0, p.pitch - 0.071, pitch - 0.07, 0.021);
          if (m.lod !== 2) {
            // The front return is visible at grazing angles looking down
            // the riser. Recessed slots interrupt its otherwise flat centre.
            m.rect(r, section, "lining", "seam", 0, -pitch * 0.412, p.pitch * 0.81, 0.063, 0.045);
            if (m.lod === 0) {
              for (const sign of [-1, 1]) {
                m.rect(
                  r,
                  section,
                  "lining",
                  "seam",
                  sign * p.pitch * 0.348,
                  0,
                  p.pitch * 0.145,
                  pitch * 0.694,
                  0.026,
                );
                m.rect(
                  r,
                  section,
                  "lining",
                  "slate",
                  sign * p.pitch * 0.348,
                  0,
                  p.pitch * 0.13,
                  pitch * 0.67,
                  0.031,
                );
              }
            }
            m.rect(
              r,
              section + ".spline",
              "band",
              "frame",
              0,
              0,
              p.pitch * 0.33,
              pitch - 0.11,
              0.04,
            );
            for (const k of [-1, 1])
              m.rect(
                r,
                section + ".side",
                "lining",
                "plate",
                k * p.pitch * 0.25,
                pitch * 0.04,
                0.033,
                pitch * 0.84,
                0.03,
              );
          }
        }
      }
    }
    for (const k of [-1, 1]) {
      const end = k === 1 ? i + 1 === c.bays : i === 0;
      const wall = side([x + (k * p.pitch) / 2, y, mid], k);
      const name = id + (k < 0 ? ".left" : ".right");
      m.peel = end && k === 1;
      // The next well already has a contact wall at its left boundary.
      if (k < 0 || end) m.rect(wall, name, "wall", "seam", 0, 0, depth, h, 0, "both");
      cheek(m, p, wall, name, depth, end);
      m.peel = false;
    }
  }
}
