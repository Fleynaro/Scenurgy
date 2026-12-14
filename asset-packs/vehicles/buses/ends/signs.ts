import type { Bus, Paint, V } from "../mesh";
import { detail, pad, strip } from "./profile";
import type { End } from "./profile";
import { legend } from "./lettering";

/** @param b - Section inventory. @param a - Chart and stock.
 * @returns Nothing. Keep the front and back texts on the same schedule.
 * The face plane is proud of the lower sill so the raked shell never clips
 * the text. A subtly deeper backing returns the housing into both corners. */
export function signs(b: Bus, a: End) {
  const { p } = b,
    e = a.e;
  const y = a.header + 0.147,
    z = a.at(0, a.header, 0.034)[2];
  const key = a.id + ".sign";
  if (a.sign) {
    // Warning lamps reserve 35% of each half. A number alone gets a more
    // compact box. Printed legends use the body finish as the sign ground.
    const width =
      2 *
      a.core *
      (p.flashers ? 0.62 : 0.95) *
      (0.6 + p.signWidth * 0.004) *
      (p.destination === "number" ? 0.52 : 1);
    const ground: Paint = p.signStyle === "printed" ? "body" : "display";
    const glyph: Paint =
      p.signStyle === "printed" ? "black" : p.signStyle === "white" ? "head" : "ink";
    const depth = 0.05 + a.rake * 0.3 + a.bow * (width / (2 * a.core)) ** 2;
    b.add(key, "DestinationSign", [0, y, z], ["black", ground], (m) => {
      pad(m, "black", e, [0, y, z], width, 0.257, depth, 0.19);
      pad(m, ground, e, [0, y, z + e * 0.005], width * 0.957, 0.229, 0.012, 0.18);
    });
    const name =
      p.destination === "school"
        ? "SCHOOL BUS"
        : p.destination === "number"
          ? ""
          : p.destination.toUpperCase();
    const route = p.destination === "school" ? "" : String(p.routeNumber);
    const ratio = route.length
      ? name.length
        ? (route.length + 1) / (route.length + name.length + 1)
        : 1
      : 0;
    const span = width * 0.86,
      inkZ = z + 0.008 * e;
    if (route)
      legend(
        b,
        key + ".route",
        "RouteNumber",
        glyph,
        [(-e * span * (1 - ratio)) / 2, y, inkZ],
        a.out,
        route,
        span * ratio * 0.9,
        0.176,
      );
    if (name)
      legend(
        b,
        key + ".name",
        "DestinationName",
        glyph,
        [(e * span * ratio) / 2, y, inkZ],
        a.out,
        name,
        span * (1 - ratio) * 0.95,
        route ? 0.135 : 0.166,
      );
  }
  if (p.flashers)
    for (const s of [-1, 1]) {
      if (a.front) {
        // One pressed black enclosure per pair. The visor extends beyond
        // both bezels. Sample the panel on the same bow as the screen.
        const centre = a.at(s * 0.825, y, 0.014);
        b.add(a.id + (s < 0 ? ".bankL" : ".bankR"), "EndPanel", centre, ["black"], (m) => {
          const n = detail(m, 6, 3, 2);
          strip(m, "black", a, s * 0.638, s * 1.012, n, y - 0.109, y + 0.112, 0.014);
          for (let j = 0; j < n; j++) {
            const u = s * (0.638 + (0.374 * j) / n),
              v = s * (0.638 + (0.374 * (j + 1)) / n);
            m.face(
              "black",
              [0, 1, 0],
              a.at(u, y + 0.112),
              a.at(v, y + 0.112),
              a.at(v, y + 0.114, 0.101),
              a.at(u, y + 0.114, 0.101),
            );
            m.face(
              "black",
              a.out,
              a.at(u, y + 0.114, 0.101),
              a.at(v, y + 0.114, 0.101),
              a.at(v, y + 0.099, 0.101),
              a.at(u, y + 0.099, 0.101),
            );
          }
        });
      }
      for (const i of [0, 1]) {
        // Paired alternating optics share a radial pitch of 17% of half span.
        const pt = a.at(s * (0.74 + i * 0.17), y, a.front ? 0.046 : 0.027);
        const r = Math.min(0.092, 0.079 * a.core),
          lens = i ? "red" : "amber";
        b.add(
          a.id + ".flash" + (s < 0 ? "L" : "R") + String(i),
          "WarningLamp",
          pt,
          ["black", lens],
          (m) => {
            pad(m, "black", e, pt, 2 * r, 2 * r, 0.065, 1);
            pad(m, lens, e, [pt[0], pt[1], pt[2] + e * 0.014], 1.66 * r, 1.66 * r, 0.019, 1);
          },
        );
      }
    }
  // The narrow strip at the roof seam stays clear of the route box.
  for (let i = 0; i < p.endMarkers; i++) {
    const u = p.endMarkers === 1 ? 0 : 1.88 * (i / (p.endMarkers - 1) - 0.5);
    const pt = a.at(u, a.roof - 0.032, 0.016);
    const lens = a.front ? "amber" : "red";
    b.add(
      a.id + ".marker" + String(i),
      "RoofMarker",
      pt,
      ["black", lens],
      (m) => {
        pad(m, "black", e, pt, 0.087, 0.041, 0.036, 0.6);
        pad(m, lens, e, [pt[0], pt[1], pt[2] + e * 0.006], 0.076, 0.032, 0.011, 0.62);
      },
      1,
    );
  }
  if (!a.front && p.brakeBar) {
    const pt = a.at(0, a.header - 0.043, 0.024);
    b.add(
      a.id + ".brake",
      "BrakeLamp",
      pt,
      ["black", "red"],
      (m) => {
        pad(m, "black", e, pt, 0.464, 0.064, 0.042);
        pad(m, "red", e, [0, pt[1], pt[2] - 0.009], 0.429, 0.035, 0.012);
      },
      1,
    );
  }
  if (a.front && p.stopPaddle) paddle(b, a);
}

/** @param b - Leading unit. @param a - Front end.
 * @returns Nothing. Fold the octagonal sign into the 1.31 m driver bay.
 * Without a driving station, present the paddle across the corner instead.
 * The hinge and outer edge then stay forward of all potential entrances.
 * The two radii leave a bright perimeter. An eighth-turn sample offset
 * of half a sector gives the stop plate horizontal top and bottom edges. */
function paddle(b: Bus, a: End) {
  const s = b.p.driveSide === "left" ? -1 : 1,
    x = s * (a.half + 0.077),
    y = a.deck.sill - 0.27,
    z = a.seam - (b.p.driverCab ? 0.72 : 0.0);
  const key = a.id + ".stop",
    n: V = [s, 0, 0];
  if (!b.p.driverCab) {
    // An extended octagonal paddle shares its mounting plane with the
    // side tangent and projects 516 mm, including the hinge.
    const centre: V = [s * (a.half + 0.28), y, z + 0.025];
    b.add(
      key,
      "StopSign",
      centre,
      ["red", "trim"],
      (m) => {
        m.rod("trim", [centre[0], y, z], centre, 0.244, 8);
        m.rod("red", centre, [centre[0], y, z + 0.03], 0.22, 8);
      },
      1,
    );
    b.box(key + ".mount", "SignBracket", "steel", [s * a.half, y, z], [0.18, 0.16, 0.046], 1);
    legend(
      b,
      key + ".legend",
      "SignLegend",
      "trim",
      [centre[0], y, z + 0.034],
      a.out,
      "STOP",
      0.35,
      0.121,
    );
    return;
  }
  b.add(
    key,
    "StopSign",
    [x, y, z],
    ["red", "trim", "black"],
    (m) => {
      const corner = (i: number, r: number, dx: number): V => [
        x + s * dx,
        y + r * Math.cos(((i + 0.5) * Math.PI) / 4),
        z + r * Math.sin(((i + 0.5) * Math.PI) / 4),
      ];
      for (let i = 0; i < 8; i++) {
        const p = corner(i, 0.221, 0),
          q = corner(i + 1, 0.221, 0),
          l = corner(i, 0.244, 0),
          r = corner(i + 1, 0.244, 0);
        const left = corner(i, 0.244, -0.024),
          right = corner(i + 1, 0.244, -0.024);
        m.face("red", n, [x, y, z], p, q);
        m.face("trim", n, p, q, r, l);
        m.face("black", [0, r[1] + l[1] - 2 * y, r[2] + l[2] - 2 * z], l, r, right, left);
        m.face("black", [-s, 0, 0], [x - s * 0.024, y, z], left, right);
      }
    },
    1,
  );
  b.box(
    key + ".mount",
    "SignBracket",
    "steel",
    [s * (a.half + 0.025), y, z + 0.13],
    [0.06, 0.174, 0.205],
    1,
  );
  legend(b, key + ".legend", "SignLegend", "trim", [x + s * 0.003, y, z], n, "STOP", 0.35, 0.121);
}
