import { mix } from "./layout";
import { tier } from "./house";
import { sideID, sides, steps, tag, type Ship, type V } from "./mesh";

/** Parametric cloth. The two arguments are fractions across and up the cut. */
type Sheet = (u: number, v: number) => V;
/** @param ship - Vessel. @param id - Unique panel address. @param shape - Billowed surface.
 * @param normal - Nominal face direction, preserved when turning yards on either tack.
 * @param type - Whether this is a main course, foretriangle or smaller panel.
 * A sail is one continuous sheet, not a closed slab. Keep a narrow headboard even
 * on a triangular sail to avoid repeated apex vertices. Mid/far output reduces
 * camber samples before it drops any large cloth from the silhouette. */
function cloth(ship: Ship, id: string, shape: Sheet, normal: V, type: "Course" | "Jib" | "Sail") {
  ship.add(id, type, shape(0.5, 0.5), ["sail"], (m) => {
    const n = steps(m.level, 9, 5, 2),
      k = steps(m.level, 6, 3, 1);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < k; j++) {
        const l = i / n,
          r = (i + 1) / n,
          b = j / k,
          t = (j + 1) / k;
        m.face("sail", normal, shape(l, b), shape(r, b), shape(r, t), shape(l, t));
      }
  });
}
/** @param ship - Assembly. @param z - Nominal spar station.
 * @returns Vertical support on the uppermost intersected roof. A spar must
 * not pass through an empty saloon. The landing envelope also stays free:
 * on a threshold mount the mast steps onto the adjacent roof edge instead. */
function footing(ship: Ship, z: number): V {
  const { p, d } = ship;
  if (
    p.decks &&
    z > d.aft - d.landing - p.mastGauge / 2 &&
    z < d.fore + d.landing + p.mastGauge / 2
  ) {
    const q = Math.min(d.fore, Math.max(d.aft, z));
    for (let i = p.decks - 1; i >= 0; i--) {
      const top = tier(ship, i);
      if (q >= top.aft - 0.001 && q <= top.fore + 0.001) return [0, top.y + p.floorHeight, q];
    }
  }
  return [0, d.top(d.station(z)), z];
}
/** @param ship - Assembly. Rig identities run aft to fore. The central spar is
 * tallest; taper outboard spars in larger groups, independently of the hull.
 * This is a static visual rig, not a force model or a control system. */
export function rig(ship: Ship) {
  const { p, d } = ship;
  if (p.rig === "none") return;
  const overall = p.mastHeight,
    y = p.freeboard,
    g = p.mastGauge,
    lean = Math.tan((Math.PI * p.mastLean) / 180),
    angle = (Math.PI * p.sailTwist) / 180,
    x = Math.cos(angle),
    z = Math.sin(angle),
    extent = p.sailWidth / 100,
    fore: V = [
      0,
      d.top(1) + p.forecastle + p.length * p.bowsprit * 0.002,
      p.length * (0.5 + p.bowsprit / 100),
    ];
  if (p.bowsprit)
    ship.rod(
      "bowsprit",
      "Bowsprit",
      "spar",
      [0, d.top(0.93) + p.forecastle, d.z(0.93)],
      fore,
      g * 0.49,
    );
  for (let j = 0; j < p.masts; j++) {
    const t = p.masts === 1 ? 0.5 : j / (p.masts - 1),
      station = d.z((p.mastShift + (t - 0.5) * p.mastSpacing) / 100),
      foot = footing(ship, station),
      id = "mast" + tag(j),
      h = overall * (p.masts === 1 ? 1 : 1 - 0.25 * Math.abs(t - 0.53)),
      // The nominal truck is measured above the deck. Mast steps on towers
      // reserve a minimum extension so a compact mast cannot point downward.
      rise = Math.max(2.4, y + h - foot[1]),
      at = (v: number): V => [0, foot[1] + rise * v, foot[2] - rise * v * lean];
    ship.rod(id, "Mast", "spar", foot, at(1), g / 2);
    if (p.tops)
      ship.rod(
        id + ".top",
        "Platform",
        "trim",
        at(0.64),
        at(0.667),
        Math.max(g * 1.8, rise * 0.03),
      );
    if (p.pennants)
      ship.add(
        id + ".flag",
        "Pennant",
        at(0.975),
        ["load", "neutral"],
        (m) => {
          const a = at(0.993),
            b = at(0.9495),
            l = 0.14 * rise;
          m.face("load", [1, 0, 0], a, b, [0.13 * l, b[1] + 0.05 * l, a[2] - l]);
          m.face(
            "neutral",
            [1, 0, 0],
            a,
            [0.025 * l, b[1] + 0.04 * l, a[2] - 0.17 * l],
            [0.13 * l, b[1] + 0.05 * l, a[2] - l],
          );
        },
        1,
      );
    if (p.rig === "wing") {
      const chord = extent * rise * 0.37;
      // A thick, rounded leading edge and a sharp trailing edge distinguish a
      // rigid wind wing from cloth even when the colour and mean area match.
      ship.add(id + ".foil", "WingSail", at(0.55), ["sail", "accent"], (m) => {
        const n = steps(m.level, 9, 5, 2);
        const pt = (u: number, v: number, s: number): V => {
          const a = at(0.05 + 0.91 * v),
            axis = (u - 0.32) * chord * (1 - v * 0.12),
            camber = s * chord * 0.15 * Math.sqrt(u) * (1 - u);
          return [x * camber + z * axis, a[1], a[2] + x * axis - z * camber];
        };
        for (const s of sides)
          for (let i = 0; i < n; i++) {
            const a = i / n,
              b = (i + 1) / n;
            m.face(
              "sail",
              [s * x, 0, -s * z],
              pt(a, 0, s),
              pt(b, 0, s),
              pt(b, 0.87, s),
              pt(a, 0.87, s),
            );
            m.face(
              "accent",
              [s * x, 0, -s * z],
              pt(a, 0.87, s),
              pt(b, 0.87, s),
              pt(b, 1, s),
              pt(a, 1, s),
            );
          }
      });
    } else if (p.rig === "square" || (p.rig === "barque" && j > 0)) {
      const step = 0.73 / p.sailTiers;
      for (let k = 0; k < p.sailTiers; k++) {
        const a = 0.19 + step * (k + 1),
          width = h * extent * (1 - (0.51 * k) / p.sailTiers),
          b = at(a),
          offset = (u: number): V => [x * width * u, b[1], b[2] + z * width * u],
          yard = id + ".yard" + tag(k);
        ship.rod(yard, "Yard", "spar", offset(-0.53), offset(0.53), g * 0.24);
        const spread = (0.9 * step * p.sailFill) / 100;
        if (p.sailFill === 0) {
          ship.rod(yard + ".furled", "Course", "sail", offset(-0.47), offset(0.47), g * 0.42);
          continue;
        }
        const draw: Sheet = (u, v) => {
          // 4u(1-u) vanishes at each side and peaks at midspan, keeping
          // corner ropes attached while the foot sags and the centre billows.
          const belly = 4 * u * (1 - u),
            q = (u - 0.5) * width * (1 - v * 0.12),
            bow = belly * (0.24 + 0.76 * (4 * v * (1 - v))) * p.belly * 0.01 * rise * spread;
          return [
            q * x - z * bow,
            b[1] - rise * spread * (1 - v) * (0.9 + 0.1 * belly),
            b[2] + q * z + x * bow + g * 0.35,
          ];
        };
        cloth(ship, yard + ".cloth", draw, [-z, 0, x], "Course");
        if (p.rigging)
          for (const s of sides) {
            const u = s < 0 ? 0 : 1;
            ship.rod(
              yard + "." + sideID(s),
              "Stay",
              "rope",
              draw(u, 0),
              at(a - step * 1.1),
              g * 0.035,
              0,
            );
          }
      }
    } else {
      // A luff along the mast, an oblique lateen yard or a broad battened
      // head uses the same ruled sheet with independent head and foot offsets.
      const lateen = p.rig === "lateen",
        junk = p.rig === "junk",
        width = rise * extent * (p.masts > 1 ? 0.74 : 1),
        chord = p.sailFill / 100,
        dir: V = [x, 0, z];
      const draw: Sheet = (u, v) => {
        const c = at(0.15 + 0.78 * v),
          leading = lateen ? 0.28 - 0.55 * v : 0,
          trailing = lateen ? -0.96 + 0.68 * v : junk ? -1 + 0.22 * v : -1 + 0.985 * v,
          run = width * mix(leading, trailing, u) * chord,
          bend = 4 * u * (1 - u) * p.belly * 0.01 * width * chord * (1 - 0.79 * v);
        return [x * bend - z * run, c[1], c[2] + x * run + z * bend];
      };
      if (chord > 0) {
        cloth(ship, id + ".cloth", draw, dir, "Sail");
        ship.rod(id + ".boom", "Boom", "spar", draw(0, 0), draw(1, 0), g * 0.32);
        if (lateen) ship.rod(id + ".yard", "Yard", "spar", draw(0, 0), draw(0, 1), g * 0.29);
        for (let k = 0; k < p.battens; k++) {
          const v = (k + 1) / (p.battens + 1);
          ship.add(
            id + ".batten" + tag(k),
            "Batten",
            draw(0.5, v),
            ["trim"],
            (m) => {
              const n = steps(m.level, 9, 5, 2);
              for (let i = 0; i < n; i++)
                m.beam("trim", draw(i / n, v), draw((i + 1) / n, v), g * 0.11, g * 0.11);
            },
            junk ? 1 : 0,
          );
        }
      }
    }
    if (p.rigging) {
      // Fan stays to two different chain plates; all end on the outer edge
      // of the weather deck. No central cable descends across the doorway.
      for (const s of sides) {
        const anchor = (t: number): V => [s * d.edge(t) * 0.97, d.top(t), d.z(t)];
        const a = anchor(Math.max(0.02, d.station(foot[2]) - 0.085)),
          b = anchor(Math.min(0.98, d.station(foot[2]) + 0.02));
        const idSide = id + "." + sideID(s),
          cap = at(0.72);
        ship.rod(idSide, "Shroud", "rope", a, cap, g * 0.041, 1);
        ship.rod(idSide + ".brace", "Shroud", "rope", b, cap, g * 0.041, 1);
        for (let k = 0; k < p.ratlines; k++) {
          const t = (0.84 * (k + 1)) / (p.ratlines + 1);
          const step = (base: V): V => [
            mix(base[0], cap[0], t),
            mix(base[1], cap[1], t),
            mix(base[2], cap[2], t),
          ];
          ship.rod(idSide + ".rung" + tag(k), "Ratline", "rope", step(a), step(b), g * 0.021, 0);
        }
      }
    }
    if (j !== p.masts - 1 || p.rig === "wing") continue;
    for (let k = 0; k < p.forestays; k++) {
      const head = at(0.93 - 0.12 * k),
        base: V = [0, fore[1], mix(fore[2], foot[2], k * 0.13)],
        lower = Math.max(base[1], foot[1] + rise * 0.14),
        width = Math.max(g * 0.8, ((base[2] - foot[2]) * 0.78) / Math.max(1, p.forestays));
      if (p.rigging) ship.rod(id + ".headstay" + tag(k), "Stay", "rope", base, head, g * 0.033, 1);
      if (p.sailFill && head[1] > lower + 0.12)
        cloth(
          ship,
          id + ".jib" + tag(k),
          (u, v) => {
            const length = (width * (1 - 0.98 * v) * p.sailFill) / 100;
            return [
              (4 * u * (1 - u) * length * p.belly) / 100,
              mix(lower, head[1], v),
              mix(base[2], head[2], v) - u * length,
            ];
          },
          [1, 0, 0],
          "Jib",
        );
    }
  }
}
