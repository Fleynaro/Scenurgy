import { digits } from "../digits";
import type { Car, Paint, Pen, V } from "../mesh";
import { boarding } from "./boarding";
import type { Bay, Layout } from "./layout";
import { belt, centre, detail, mix, span, windowBand } from "./layout";
import type { Sheet } from "./glazing";
import { glass, rect } from "./glazing";

/** @param t - Resolved body. @param s - Shared envelope. @param pt - Side plane.
 * @param side - Signed X side. @param bay - Run between two vestibules.
 * @param sill - Lower edge of the window ribbon. @param m - Active writer.
 * Partition the stock into skirt, waist and stripe. A swept stripe rises
 * towards the driving end in car coordinates, independently of bay count.
 * Using the same function at both ends avoids mismatched runs across doors. */
function waist(t: Car, s: Layout, pt: Sheet, side: number, bay: Bay, sill: number, m: Pen) {
  const { p } = t,
    { base } = s,
    { a, b } = bay,
    n: V = [side, 0, 0];
  const y = base + 0.095;
  const first = belt(t, s, sill, a),
    h = first.height;
  rect(m, p.coachSkirt, pt, n, a, b, base, y);
  if (p.livery === "solid") rect(m, "body", pt, n, a, b, y, sill);
  else {
    // Intermediate knots keep the cubic taper visible on long single
    // spans. Straight bands require just one quad across the full bay.
    const cuts = p.livery === "swoop" ? detail(m, 8, 4, 2) : 1;
    let u = first.low,
      left = a;
    for (let i = 1; i <= cuts; i++) {
      const right = mix(a, b, i / cuts),
        v = belt(t, s, sill, right).low;
      m.face(
        p.livery === "twoTone" ? "secondary" : "body",
        n,
        pt(left, y),
        pt(right, y),
        pt(right, v),
        pt(left, u),
      );
      m.face("accent", n, pt(left, u), pt(right, v), pt(right, v + h), pt(left, u + h));
      m.face("body", n, pt(left, u + h), pt(right, v + h), pt(right, sill), pt(left, sill));
      left = right;
      u = v;
    }
    if (p.livery === "racing")
      rect(m, "secondary", pt, n, a, b, u + h + 0.01, u + h + 0.026, 0.003);
  }
  if (p.coachPinstripe) rect(m, "accent", pt, n, a, b, sill - 0.022, sill - 0.008, 0.002);
}

/** @param t - Current vehicle. @param s - Layout. @param id - Wall path.
 * @param side - Signed X side. @param pt - Projector for the current side.
 * @param bay - Longitudinal wall interval. @param base - This storey's floor.
 * @param cap - Storey limit. @param lower - Whether to continue the waist.
 * Each row of panes takes the nearest integral count to the nominal pitch.
 * A narrow reserved jamb remains opaque. Doors and glass never sit on top
 * of a full-height wall, even in the distance representation. */
function windows(
  t: Car,
  s: Layout,
  id: string,
  side: number,
  pt: Sheet,
  bay: Bay,
  base: number,
  cap: number,
  lower: boolean,
) {
  const { p } = t,
    n: V = [side, 0, 0],
    { a, b } = bay;
  const count = span(bay) < 0.72 ? 0 : Math.max(1, Math.round(span(bay) / p.windowPitch));
  const pitch = span(bay) / Math.max(1, count);
  const gap = pitch * mix(0.51, 0.099, p.windowWidth / 100);
  const { bottom, height } = windowBand(t, s, base, cap);
  const top = bottom + height,
    inset = 0.036;
  const inks: Paint[] = ["body", s.ribbon];
  if (lower) {
    inks.push(p.coachSkirt);
    if (p.livery !== "solid" || p.coachPinstripe) inks.push("accent");
    if (p.livery === "racing" || p.livery === "twoTone") inks.push("secondary");
  }
  t.add(id, "CoachSide", pt(centre(bay), (cap + base) / 2), inks, (m) => {
    if (lower) waist(t, s, pt, side, bay, bottom, m);
    else rect(m, "body", pt, n, a, b, base, bottom);
    rect(m, "body", pt, n, a, b, top, cap);
    if (!count) {
      rect(m, s.ribbon, pt, n, a, b, bottom, top);
      return;
    }
    rect(m, s.ribbon, pt, n, a, b, bottom, bottom + inset);
    rect(m, s.ribbon, pt, n, a, b, top - inset, top);
    for (let j = 0; j <= count; j++) {
      const z = a + j * pitch;
      rect(
        m,
        s.ribbon,
        pt,
        n,
        Math.max(a, z - gap / 2),
        Math.min(b, z + gap / 2),
        bottom + inset,
        top - inset,
      );
    }
  });
  for (let j = 0; j < count; j++) {
    const l = a + j * pitch + gap / 2,
      r = a + (j + 1) * pitch - gap / 2,
      z = (l + r) / 2;
    const key = id + ".w" + String(j),
      mid = (bottom + top) / 2;
    glass(t, key, "CoachWindow", pt, n, l, r, bottom + inset, top - inset, p.windowFrame);
    if (s.baggage) continue;
    if (p.windowDividers === "centre" || p.windowDividers === "cross")
      t.box(
        key + ".post",
        "Mullion",
        p.windowFrame,
        pt(z, mid, -0.008),
        [0.031, height - 2 * inset, 0.031],
        1,
      );
    if (p.windowDividers === "transom" || p.windowDividers === "cross")
      t.box(
        key + ".rail",
        "Mullion",
        p.windowFrame,
        pt(z, top - 0.27 * height, -0.004),
        [0.031, 0.029, r - l],
        1,
      );
    if (p.windowShade)
      t.box(
        key + ".hood",
        "SunHood",
        "steel",
        pt(z, top + 0.018, 0.037),
        [0.075, 0.032, r - l + 0.04],
        1,
      );
    if (p.windowCurtains !== "none") {
      const width =
        (r - l) * (p.windowCurtains === "drawn" ? 0.5 : p.windowCurtains === "half" ? 0.25 : 0.105);
      for (const edge of [l, r]) {
        const start = edge === l ? l : r - width;
        // Alternating depths produce four fabric pleats from a single strip.
        t.add(
          key + (edge === l ? ".left" : ".right"),
          "Curtain",
          pt(start + width / 2, mid, -0.066),
          ["canvas"],
          (m) => {
            for (let i = 0; i < 8; i++) {
              const u = start + (width * i) / 8,
                v = u + width / 8;
              const x = i % 2 ? -0.051 : -0.078,
                y = i % 2 ? -0.078 : -0.051;
              m.face("canvas", n, pt(u, bottom, x), pt(v, bottom, y), pt(v, top, y), pt(u, top, x));
            }
          },
          0,
        );
      }
    }
  }
  if (lower)
    for (let f = 0; f < p.coachFlutes; f++) {
      const y = base + 0.12 + ((bottom - base - 0.18) * (f + 0.5)) / p.coachFlutes;
      t.box(
        id + ".flute" + String(f),
        "BodyFlute",
        "steel",
        pt(centre(bay), y, 0.005),
        [0.01, 0.014, span(bay)],
        0,
      );
    }
}

/** @param s - Body dimensions. @param angle - Shoulder angle in radians,
 * 0 on the wall and π/2 at the roof. @returns Positive half width and
 * height. End caps and the cab shell reuse this exact ellipse. */
export function shoulder(s: Layout, angle: number) {
  return { x: s.half - s.rollX * (1 - Math.cos(angle)), y: s.eave + s.rollY * Math.sin(angle) };
}

/** @param t - Assembly. @param s - Envelope. @param end - Signed Z end.
 * A real glazed gangway leaf shares the centreline with the external
 * bellows. Its own access port lies on the floor between the two stiles. */
function bulkhead(t: Car, s: Layout, end: number) {
  const { p } = t,
    z = end < 0 ? s.space.a : s.space.b,
    n: V = [0, 0, end];
  const pt: Sheet = (x, y, offset = 0) => [x, y, z + end * offset];
  const id = end < 0 ? "coach.aft" : "coach.fore",
    open = p.coachEnds !== "blank";
  const h = Math.min((s.two ? s.upper - 0.09 : s.eave) - 0.038, s.base + 2.01),
    w = 0.48;
  t.add(id, "CoachEnd", pt(0, (s.eave + s.base) / 2), ["body"], (m) => {
    if (open) {
      rect(m, "body", pt, n, -s.half, -w, s.base, h);
      rect(m, "body", pt, n, w, s.half, s.base, h);
      rect(m, "body", pt, n, -s.half, s.half, h, s.eave);
    } else rect(m, "body", pt, n, -s.half, s.half, s.base, s.eave);
    const k = detail(m, 9, 5, 3);
    for (let j = 0; j < k; j++) {
      const a = shoulder(s, (j * Math.PI) / (2 * k)),
        b = shoulder(s, ((j + 1) * Math.PI) / (2 * k));
      m.face("body", n, pt(-a.x, a.y), pt(a.x, a.y), pt(b.x, b.y), pt(-b.x, b.y));
    }
  });
  if (!open) return;
  const leaf = id + ".leaf",
    glazed = p.coachEnds === "glazed",
    lo = s.base + 0.81,
    hi = h - 0.165;
  t.add(leaf, "GangwayDoor", pt(0, (s.base + h) / 2), ["gunmetal"], (m) => {
    if (!glazed) {
      rect(m, "gunmetal", pt, n, -w, w, s.base, h);
      return;
    }
    rect(m, "gunmetal", pt, n, -w, w, s.base, lo);
    rect(m, "gunmetal", pt, n, -w, w, hi, h);
    rect(m, "gunmetal", pt, n, -w, -0.32, lo, hi);
    rect(m, "gunmetal", pt, n, 0.32, w, lo, hi);
  });
  if (glazed) glass(t, leaf + ".pane", "DoorGlass", pt, n, -0.32, 0.32, lo, hi, "rubber");
  t.port(leaf, "entry", pt(0, s.base));
  for (const side of [-1, 1]) {
    if (!p.coachTailLights) continue;
    const x = side * (s.half - 0.215),
      y = s.base + 0.82;
    t.add(
      id + (side < 0 ? ".left" : ".right"),
      "TailLamp",
      pt(x, y),
      ["black", "red"],
      (m) => {
        // The wall itself closes the lamp. A second coplanar disc at
        // its foot would flicker through the wall from inside the car.
        // Join the bezel to the raised lens with one annular chamfer.
        const k = detail(m, 13, 7, 4);
        const rim = (i: number, radius: number, depth: number) => {
          const a = (2 * Math.PI * i) / k;
          return pt(x + radius * Math.cos(a), y + radius * Math.sin(a), depth);
        };
        for (let i = 0; i < k; i++) {
          const a = (2 * Math.PI * (i + 0.5)) / k;
          const l = rim(i, 0.092, 0.025),
            r = rim(i + 1, 0.092, 0.025);
          const f = rim(i, 0.071, 0.038),
            g = rim(i + 1, 0.071, 0.038);
          m.face(
            "black",
            [Math.cos(a), Math.sin(a), 0],
            rim(i, 0.092, 0),
            rim(i + 1, 0.092, 0),
            r,
            l,
          );
          m.face("black", n, l, r, g, f);
          m.face("red", n, f, g, pt(x, y, 0.038));
        }
      },
      1,
    );
  }
}

/** @param t - Car receiving all body parts. @param s - Resolved plan.
 * Side doors interrupt the lower floor only. A double-decker carries a
 * continuous, independent ribbon of glass across its upper floor. */
export function shell(t: Car, s: Layout) {
  const { p } = t,
    { a, b } = s.space,
    z = centre(s.space),
    length = span(s.space);
  const at: V = [0, (s.base + s.top) / 2, z];
  t.add("coach", "Carriage", at, [], () => {}, -1);
  t.proxy("coach", at, [t.d.width, t.d.height, length]);
  t.add("coach.roof", "CoachRoof", [0, s.top, z], [p.coachRoof], (m) => {
    const w = s.half - s.rollX;
    m.face(p.coachRoof, [0, 1, 0], [-w, s.top, a], [w, s.top, a], [w, s.top, b], [-w, s.top, b]);
    const k = detail(m, 9, 5, 3);
    for (const sign of [-1, 1])
      for (let j = 0; j < k; j++) {
        const q = shoulder(s, (j * Math.PI) / (2 * k)),
          r = shoulder(s, ((j + 1) * Math.PI) / (2 * k));
        // Inverse gradient radii are those of an ellipse's implicit equation.
        m.face(
          p.coachRoof,
          [sign, 1, 0],
          [sign * q.x, q.y, a],
          [sign * q.x, q.y, b],
          [sign * r.x, r.y, b],
          [sign * r.x, r.y, a],
          (v) => [
            (v[0] - sign * w) / (s.rollX * s.rollX),
            (v[1] - s.eave) / (s.rollY * s.rollY),
            0,
          ],
        );
      }
  });
  bulkhead(t, s, -1);
  if (!t.d.cab) bulkhead(t, s, 1);
  for (const side of [-1, 1] as const) {
    const id = side < 0 ? "coach.left" : "coach.right",
      n: V = [side, 0, 0];
    const pt: Sheet = (z, y, d = 0) => [side * (s.half + d), y, z];
    t.add(id, "CoachSide", pt(z, at[1]), ["body"], (m) => {
      const cap = s.two ? s.upper : s.eave;
      for (const door of s.doors) rect(m, "body", pt, n, door.a, door.b, s.doorTop, cap);
    });
    if (p.coachEaves !== "none")
      t.box(
        id + ".gutter",
        "RainGutter",
        p.coachEaves === "slim" ? "roof" : p.coachEaves,
        pt(z, s.eave - 0.017, 0.009),
        [0.018, 0.027, length],
        1,
      );
    for (const [i, bay] of s.walls.entries())
      windows(
        t,
        s,
        id + ".wall" + String(i),
        side,
        pt,
        bay,
        s.base,
        s.two ? s.upper : s.eave,
        true,
      );
    if (s.two) windows(t, s, id + ".upper", side, pt, s.space, s.upper, s.eave, false);
    for (const [i, bay] of s.doors.entries())
      boarding(t, s, id + ".door" + String(i), side, bay, pt);
    // Serial and destination occupy a fixed exterior fascia, clear of trims.
    // The number painter has its own semantic children within that panel.
    if (p.numbering)
      digits(
        t,
        id + ".serial",
        pt(centre(s.long), s.base + 0.195, 0.019),
        side,
        p.serial,
        4,
        0.104,
        "black",
      );
    if (t.d.cab && p.unitDestination) {
      const at = pt(s.long.b - 0.34, s.eave - 0.068, 0.019);
      t.box(id + ".display", "RouteDisplay", "black", at, [0.031, 0.115, 0.5], 1);
      digits(t, id + ".display.number", pt(at[2], at[1], 0.038), side, p.route, 3, 0.088, "amber");
    }
  }
}
