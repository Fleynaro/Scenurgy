import type { Bus, Paint, V } from "./mesh";
import type { Door } from "./layout";
import { legend } from "./ends/lettering";

/** Continuous mounting rectangle in section coordinates. Z increases from
 * stern to nose. The vertical interval lies strictly above the lower lights. */
interface Bay {
  /** First admissible longitudinal station, metres. */ readonly from: number;
  /** Last admissible station, metres. */ readonly to: number;
  /** Bottom clear of window seals, metres above ground. */ readonly low: number;
  /** Top clear of gutter or second sill, metres above ground. */ readonly high: number;
}

/** @param b - Resolved vehicle section. @param s - Side sign.
 * @returns Longitudinal pieces remaining after subtracting door modules.
 * The ground-level lintel is above every wheel crown. On two-deck models,
 * the blind spandrel extends all the way up to the upper deck sill. */
function strips(b: Bus, s: number): Bay[] {
  const { d } = b,
    [lower, upper] = d.decks;
  if (!lower) throw Error("Missing bus entrance level");
  // A 15 mm return separates each attachment from the glazing. The last
  // 140 mm below the crown contains the 90 mm roll and a rain channel.
  const low = lower.lintel + 0.015,
    high = upper ? upper.sill - 0.015 : d.height - 0.14;
  const spans: Bay[] = [];
  let from = d.back;
  /** @param to - Next jamb or end seam. Reserve 30 mm at each end
   * for hardware. Reject fragments narrower than a small number box. */
  function span(to: number): void {
    if (to - from > 0.35) spans.push({ from: from + 0.03, to: to - 0.03, low, high });
  }
  for (const door of d.doors.filter((a) => a.side === s).sort((a, b) => a.z - b.z)) {
    span(door.z - door.width / 2);
    from = door.z + door.width / 2;
  }
  span(d.front);
  return spans;
}

/** @param b - Unit. @param id - Side parent. @param s - Outside direction.
 * @param bay - Frontmost stock. @returns Remaining part of this same bay
 * after placing a route box and allowing 40 mm to the next fitting.
 * One to three digits use the same reader-facing alphabet as the ends. */
function route(b: Bus, id: string, s: number, bay: Bay): Bay {
  const { p, d } = b;
  const text = String(p.sideRoute || p.routeNumber);
  // The metre budget grows with label length but never overlaps a post.
  // Reserve one character width beyond the ink at each end of the board.
  const h = Math.min(0.15 + 0.00145 * p.sideSignSize, bay.high - bay.low);
  const w = Math.min(bay.to - bay.from, h * (text.length * 0.9 + 1.1));
  const z = bay.to - w / 2,
    y = (bay.low + bay.high) / 2,
    x = (s * d.width) / 2;
  const key = id + ".route";
  // The 24 mm housing remains well inside the 91 mm slider throw; offsets
  // keep lettering above its ground without a coplanar depth contest.
  b.box(key, "RouteDisplay", "display", [x + s * 0.011, y, z], [0.024, h, w]);
  const ink = p.signStyle === "white" ? "head" : p.signStyle === "printed" ? "trim" : "ink";
  legend(
    b,
    key + ".number",
    "RouteNumber",
    ink,
    [x + s * 0.026, y, z],
    [s, 0, 0],
    text,
    w * 0.77,
    h * 0.73,
  );
  return { ...bay, to: bay.to - w - 0.04 };
}

/** @param b - Unit. @param parent - Side panel path. @param s - Side sign.
 * @param bay - Available header interval. @returns Nothing.
 * The poster fills only opaque stock. Its aspect and the user-selected
 * alignment can change without changing the adjoining lettering, doors
 * or glazing. No texture files, external logos or fonts are used. */
function advertisement(b: Bus, parent: string, s: number, bay: Bay): void {
  const { d, p } = b,
    run = bay.to - bay.from;
  // A minimum 700 mm field keeps even the longer phrase recognisable.
  // The width control consumes between 32% and all the available run,
  // with a six-metre limit for unusually long uninterrupted bus flanks.
  if (run < 0.7 || p.advert === "none") return;
  const w = Math.min(run, Math.max(0.7, Math.min(run, 6) * (0.32 + 0.0068 * p.advertWidth)));
  const h = Math.min(0.62, bay.high - bay.low, w * 0.29);
  const z = bay.from + w / 2 + ((run - w) * p.advertPosition) / 100,
    y = (bay.high + bay.low) / 2;
  const x = (s * d.width) / 2,
    key = parent + ".poster",
    normal: V = [s, 0, 0];
  const field: Paint =
    p.advertFinish === "light" ? "trim" : p.advertFinish === "dark" ? "black" : "accent";
  const ink: Paint = p.advertFinish === "light" ? "black" : "trim";
  const colour: Paint = p.advertFinish === "light" ? "body" : "stripe";
  b.box(key, "Advertisement", field, [x + s * 0.003, y, z], [0.008, h, w]);
  // A vertical cut divides the illustration from its title. The logo area
  // grows with width up to one third of the poster. Drawing towards -s*Z
  // is the reader's right on both banks.
  const width = Math.min(0.32 * w, 2.1 * h);
  const centre = z + (s * (w - width)) / 2;
  const title = { city: "CITY PASS", coast: "SUN COAST", alpine: "ALPINE RAIL" }[p.advert];
  legend(
    b,
    key + ".text",
    "AdvertSlogan",
    ink,
    [x + s * 0.013, y, z - (s * width) / 2],
    normal,
    title,
    (w - width) * 0.91,
    h * 0.54,
  );
  /** @param u - Reader-right coordinate relative to illustration width.
   * @param v - Up coordinate relative to full height. @param relief - Additional
   * depth in metres. @returns A point on the outer vinyl print. */
  const point = (u: number, v: number, relief = 0): V => [
    x + s * (0.009 + relief),
    y + v * h,
    centre - s * u * width,
  ];
  b.add(key + ".art", "AdvertIllustration", point(0, 0), [colour, ink, "rail"], (m) => {
    // The horizon and border are part of one printed scene. A sun disc
    // uses a triangle fan with decreasing angular resolution. The radius
    // is measured in height units on both axes to preserve its aspect.
    const strokes = m.level === 0 ? 18 : m.level === 1 ? 10 : 6;
    const sun = (i: number): V => {
      const a = (i * 2 * Math.PI) / strokes;
      return point(0.18 + ((0.15 * h) / width) * Math.cos(a), 0.19 + 0.15 * Math.sin(a));
    };
    for (let i = 0; i < strokes; i++) m.face("rail", normal, point(0.18, 0.19), sun(i), sun(i + 1));
    // Give the type a thin underline even on a very wide poster.
    const end = w / width - 0.56;
    m.face(
      colour,
      normal,
      point(0.56, -0.37),
      point(end, -0.37),
      point(end, -0.32),
      point(0.56, -0.32),
    );
    if (p.advert === "alpine") {
      // Overlapping triangular silhouettes with a small contrasting snowcap.
      m.face(
        colour,
        normal,
        point(-0.45, -0.34, 0.001),
        point(-0.11, 0.36, 0.001),
        point(0.23, -0.34, 0.001),
      );
      m.face(
        ink,
        normal,
        point(-0.21, 0.15, 0.003),
        point(-0.11, 0.36, 0.003),
        point(-0.01, 0.15, 0.003),
      );
      m.face(
        ink,
        normal,
        point(-0.04, -0.34, 0.003),
        point(0.24, 0.065, 0.003),
        point(0.44, -0.34, 0.003),
      );
    } else if (p.advert === "city") {
      // Six independently varied heights form a skyline without lettering
      // geometry in the fastest representation.
      const heights = [0.03, 0.18, 0.35, 0.11, -0.05, 0.04];
      for (const [i, top] of heights.entries()) {
        const u = -0.44 + 0.145 * i;
        m.face(
          i % 2 ? ink : colour,
          normal,
          point(u, -0.35, 0.002),
          point(u + 0.12, -0.35, 0.002),
          point(u + 0.12, top, 0.002),
          point(u, top, 0.002),
        );
      }
    } else {
      // Two sinusoidal ribbons. Adjacent crests sit at a quarter wavelength
      // phase offset and are vertically spaced by more than their amplitude.
      const edge = (i: number, row: number, dy: number): V =>
        point(
          -0.43 + (0.86 * i) / strokes,
          -0.25 +
            0.19 * row +
            0.055 * Math.sin((i * 4 * Math.PI) / strokes + (row * Math.PI) / 2) +
            dy,
          0.002,
        );
      for (const j of [0, 1])
        for (let i = 0; i < strokes; i++)
          m.face(
            j ? ink : colour,
            normal,
            edge(i, j, 0),
            edge(i + 1, j, 0),
            edge(i + 1, j, 0.067),
            edge(i, j, 0.067),
          );
    }
  });
}

/** @param b - Current unit. @param key - Door address. @param s - Side sign.
 * @param at - Badge centre on the outer face. @param size - Square side in metres.
 * @returns Nothing. The simplified international wheelchair pictogram uses
 * a broken wheel, column and bent leg in a normalized square. It marks the
 * selected entrance graphically without asserting a working ramp or lift. */
function access(b: Bus, key: string, s: number, at: V, size: number): void {
  const id = key + ".access",
    out: V = [s, 0, 0];
  b.box(id, "AccessDecal", "accent", at, [0.005, size, size], 1);
  /** @param u - Horizontal position. @param v - Vertical position.
   * @returns Reader-relative point at 4 mm relief from the decal centre. */
  const xy = (u: number, v: number): V => [
    at[0] + s * 0.004,
    at[1] + size * v,
    at[2] - s * size * u,
  ];
  b.add(
    id + ".symbol",
    "WheelchairSymbol",
    at,
    ["trim"],
    (m) => {
      // Arc from 112 to 348 degrees leaves room at the upper right for the
      // seat. Two radii cut an annulus. Separate head disc and limbs are one
      // printed symbol, all sharing the same opaque surface slot.
      const n = m.level === 0 ? 18 : 10;
      const wheel = (i: number, r: number): V => {
        const t = ((112 + (236 * i) / n) * Math.PI) / 180;
        return xy(-0.119 + r * Math.cos(t), -0.153 + r * Math.sin(t));
      };
      const head = (i: number): V =>
        xy(
          -0.14 + 0.087 * Math.cos((i * 2 * Math.PI) / n),
          0.315 + 0.087 * Math.sin((i * 2 * Math.PI) / n),
        );
      for (let i = 0; i < n; i++) {
        m.face(
          "trim",
          out,
          wheel(i, 0.214),
          wheel(i + 1, 0.214),
          wheel(i + 1, 0.277),
          wheel(i, 0.277),
        );
        m.face("trim", out, xy(-0.14, 0.315), head(i), head(i + 1));
      }
      // Draw the torso, arm, seat, shin and foot. The clearance envelope
      // [-.45,.45] leaves a visible margin against the contrasting ground.
      m.face(
        "trim",
        out,
        xy(-0.173, 0.193),
        xy(-0.095, 0.193),
        xy(-0.052, -0.048),
        xy(-0.135, -0.048),
      );
      m.face("trim", out, xy(-0.1, 0.153), xy(0.123, 0.153), xy(0.123, 0.096), xy(-0.1, 0.096));
      m.face(
        "trim",
        out,
        xy(-0.135, -0.048),
        xy(0.173, -0.048),
        xy(0.205, 0.021),
        xy(-0.135, 0.021),
      );
      m.face("trim", out, xy(0.143, -0.048), xy(0.205, 0.021), xy(0.35, -0.27), xy(0.286, -0.307));
      m.face(
        "trim",
        out,
        xy(0.286, -0.307),
        xy(0.408, -0.258),
        xy(0.381, -0.202),
        xy(0.26, -0.252),
      );
    },
    1,
  );
}

/** @param b - Current section. @param door - Physical entrance aperture.
 * @param marked - Whether this entrance gets the pictogram.
 * @returns Nothing. The outer badge and interior request display occupy
 * opposite faces of the same fixed header. Both stay above the moving leaves. */
function threshold(b: Bus, door: Door, marked: boolean): void {
  const { p, d } = b,
    deck = d.decks[0];
  if (!deck) throw Error("Missing bus entrance level");
  const { z, side: s, width, top } = door,
    key = (s < 0 ? "sideL" : "sideR") + ".door" + String(door.index);
  // Leave at least 6 mm under the ceiling and clear the exterior gutter.
  const free = Math.min(deck.ceiling - 0.006, d.height - 0.135) - top;
  const h = Math.min(0.164, free * 0.78),
    y = top + free / 2;
  if (marked) access(b, key, s, [s * (d.width / 2 + 0.002), y, z + width * 0.3], h);
  if (p.stopRequest === "off") return;
  const x = s * (d.width / 2 - 0.071),
    id = key + ".request";
  const w = Math.min(width * 0.75, 4.5 * h);
  b.box(id, "StopIndicator", "display", [x, y, z], [0.026, h, w], 1);
  // STOP reads towards the passenger cabin. A dim, unlit standby band
  // retains its housing but no lit legend until a request is shown.
  if (p.stopRequest === "requested")
    legend(
      b,
      id + ".legend",
      "SignLegend",
      "ink",
      [x - s * 0.016, y, z],
      [-s, 0, 0],
      "STOP",
      w * 0.82,
      h * 0.72,
    );
  else
    b.box(
      id + ".standby",
      "SignLegend",
      "steel",
      [x - s * 0.015, y, z],
      [0.003, h * 0.07, w * 0.52],
      1,
    );
}

/** @param b - Section with completed sides and entry paths.
 * @returns Nothing. Use each bank's physical cuts independently. The side
 * number has priority on the leading section. Ads use the widest remaining
 * stock on each requested side. Controls never introduce glass occluders. */
export function information(b: Bus): void {
  const { p, d } = b;
  for (const s of [-1, 1]) {
    const bank = s === (p.driveSide === "left" ? -1 : 1) ? "curb" : "driver";
    const id = s < 0 ? "sideL" : "sideR";
    const doors = d.doors.filter((v) => v.side === s);
    if (p.accessDecal !== "none" || p.stopRequest !== "off") {
      const selected =
        p.accessDecal === "middle"
          ? Math.floor(doors.length / 2)
          : p.accessDecal === "rear"
            ? doors.length - 1
            : 0;
      for (const door of doors)
        threshold(
          b,
          door,
          p.accessDecal === "all" || (p.accessDecal !== "none" && door.index === selected),
        );
    }
    const sign = !d.index && (p.sideSign === "both" || p.sideSign === bank);
    const poster = p.advert !== "none" && (p.advertSide === "both" || p.advertSide === bank);
    if (!sign && !poster) continue;
    const spans = strips(b, s);
    const front = spans.at(-1);
    if (sign && front) spans[spans.length - 1] = route(b, id, s, front);
    const widest = spans.sort((a, c) => c.to - c.from - (a.to - a.from))[0];
    if (poster && widest) advertisement(b, id, s, widest);
  }
}
