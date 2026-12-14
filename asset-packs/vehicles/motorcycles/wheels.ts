import { curveSamples } from "../fabrication/curves";
import { cuts, hand, mix, move, polar, sides, turn, annulus, type V, type Pen } from "./forms";
import type { Bike } from "./assembly";
import { rad, type Wheel } from "./layout";

/** @param t - Assembly receiving one ground contact. @param w - Spindle.
 * @returns Nothing. Road tyres lean onto a toroidal shoulder, rather than
 * the flat tread slab used by trucks. An elliptic meridian runs from the
 * bead on one side, over the exact crown, to the opposite bead. */
function carcass(t: Bike, w: Wheel) {
  const { at, id, r, rim, w: half } = w,
    p = t.p;
  // Stop a little beyond the widest section so the sidewall tucks back
  // into the rim. The algebra below gives radius(thetaMax) = rim.
  // 2.04 rad passes the section maximum at π/2 by 27 degrees. That
  // leaves a round shoulder above the metal lip even for the widest tyre.
  const stop = 2.04,
    h = (r - rim) / (1 - Math.cos(stop));
  const point = (theta: number, a: number, pad = 0) =>
    polar(at, half * Math.sin(theta) + pad, r - h * (1 - Math.cos(theta)), a);
  t.part(id + ".tyre", "Tyre", at, ["tyre"], (m) => {
    const n = curveSamples(m, [40, 64, 80, 96], [28, 36, 40, 48], 20),
      k = cuts(m, 10, 6, 3);
    for (let j = -k; j < k; j++) {
      const lo = (j * stop) / k,
        hi = ((j + 1) * stop) / k;
      let a = point(lo, 0),
        b = point(hi, 0);
      for (let i = 1; i <= n; i++) {
        const angle = (i * turn) / n,
          c = point(hi, angle),
          d = point(lo, angle);
        // Inverse scale is the normal transform for an ellipse. Normalise
        // in the writer only once, after rotation about the axle.
        const normal = (v: V): V => {
          const angle = v === a || v === d ? lo : hi,
            radial = Math.cos(angle) / (h * (r - h * (1 - Math.cos(angle))));
          return [Math.sin(angle) / half, (v[1] - at[1]) * radial, (v[2] - at[2]) * radial];
        };
        m.face("tyre", normal(a), a, b, c, d, normal);
        a = d;
        b = c;
      }
    }
  });
  t.proxy(id + ".tyre", at, [2 * half, 2 * r, 2 * r]);
  for (const side of sides)
    if (p.whitewall > 0) {
      // A white vulcanised band follows the tyre itself, not a flat solid
      // decal across the spokes. The tiny proud seam prevents Z fighting.
      t.part(id + ".tyre." + hand(side), "Whitewall", move(at, side * half), ["ivory"], (m) => {
        const n = curveSamples(m, [40, 64, 80, 96], [28, 36, 40, 48], 20),
          k = cuts(m, 5, 3, 2);
        const end = stop - 0.07;
        for (let j = 0; j < k; j++) {
          const u = (end - (j * 0.011 * p.whitewall) / k) * side,
            v = (end - ((j + 1) * 0.011 * p.whitewall) / k) * side;
          const pos = (q: number, i: number) =>
            point(q, (i * turn) / n, side * (m.level === 2 ? 0.005 : 0.0018));
          for (let i = 0; i < n; i++)
            m.face("ivory", [side, 0, 0], pos(u, i), pos(v, i), pos(v, i + 1), pos(u, i + 1));
        }
      });
    }
  if (p.tread === "slick") return;
  // A course owns a distinct hit range. Both shoulders get staggered
  // blocks. Their top vertices stay within the nominal rolling cylinder;
  // a centre strip at X=0 carries the same road port even at LOD2.
  // The road profile uses narrow raised ribbons, the trail profile
  // separate blocks. A half-pitch offset avoids a transverse seam.
  const blocks = p.tread === "blocks",
    road = p.tread === "road";
  for (let i = 0; i < p.blockCount; i++)
    for (const side of sides) {
      const a = ((i + (side < 0 ? 0.5 : 0)) * turn) / p.blockCount;
      const width = (turn / p.blockCount) * (road ? 0.085 : blocks ? 0.51 : 0.37);
      const u = side * (road ? 0.17 : 0.42),
        v = side * (road ? 1.32 : 1.15),
        lean = width * (road ? 4 : 0.23);
      t.part(
        id + ".tyre." + hand(side) + "Lug" + String(i),
        "TreadLug",
        point((u + v) / 2, a),
        ["rubber"],
        (m) => {
          const n = road ? 4 : 2;
          for (let j = 0; j < n; j++) {
            const corner = (s: number, k: number, top: boolean) => {
              const theta = u + (v - u) * k,
                phi = a + lean * k + s * width;
              const radius = r - h * (1 - Math.cos(theta));
              // The cut penetrates the carcass; its exterior is capped at r.
              const outer = Math.min(r, radius + (road ? 0.0017 : blocks ? 0.017 : 0.009));
              return polar(at, half * Math.sin(theta), top ? outer : radius - 0.005, phi);
            };
            const lo = j / n,
              hi = (j + 1) / n;
            const a0 = corner(0, lo, true),
              a1 = corner(1, lo, true),
              b0 = corner(0, hi, true),
              b1 = corner(1, hi, true);
            m.face("rubber", [0, Math.cos(a), Math.sin(a)], a0, a1, b1, b0);
            if (!road) {
              for (const s of [0, 1]) {
                const sign = 2 * s - 1;
                m.face(
                  "rubber",
                  [0, -sign * Math.sin(a), sign * Math.cos(a)],
                  corner(s, lo, false),
                  corner(s, hi, false),
                  corner(s, hi, true),
                  corner(s, lo, true),
                );
              }
              for (const k of [lo, hi])
                if (k === 0 || k === 1)
                  m.face(
                    "rubber",
                    [side * (2 * k - 1), 0, 0],
                    corner(0, k, false),
                    corner(1, k, false),
                    corner(1, k, true),
                    corner(0, k, true),
                  );
            }
          }
        },
        road ? 0 : 1,
      );
    }
}

/** @param t - Current stock. @param w - One wheel frame.
 * @returns Nothing. Crossed wire spokes switch hub flanges in pairs;
 * split cast arms have a shared root but two independently labelled tips. */
function rim(t: Bike, w: Wheel) {
  const { p } = t,
    { at, id, rim: r, w: half } = w,
    depth = half * 0.87;
  t.part(id + ".rim", "Rim", at, ["rim"], (m) => {
    annulus(m, "rim", at, r * 0.91, r + 0.004, depth);
  });
  for (const s of sides)
    if (p.rimStripe) {
      const pos = move(at, s * depth);
      t.part(
        id + ".rim." + hand(s),
        "RimStripe",
        pos,
        ["accent"],
        (m) => {
          annulus(m, "accent", pos, r * 0.955, r * 0.985, 0.0015);
        },
        1,
      );
    }
  const hub = r * 0.245;
  t.rod(id + ".hub", "Hub", "hub", move(at, -half), move(at, half), hub);
  t.rod(id + ".hub.pin", "Axle", "trim", move(at, -w.leg - 0.012), move(at, w.leg + 0.012), 0.016);
  if (p.wheel === "disc") {
    t.rod(
      id + ".rim.cover",
      "WheelCover",
      "rim",
      move(at, -depth * 0.67),
      move(at, depth * 0.67),
      r * 0.93,
    );
    return;
  }
  const wire = p.wheel === "wire",
    count = wire ? 2 * p.wirePairs : p.spokes;
  for (let i = 0; i < count; i++) {
    const start = (i * turn) / count,
      side = i % 2 === 0 ? 1 : -1;
    const path = id + ".rim.spoke" + String(i);
    if (wire) {
      // The lacing angle spans just under three eyelets. With a small
      // number of pairs, cap it to avoid passing through the hub axis.
      const end = start + side * Math.min(0.64, (2.8 * turn) / count);
      const a = polar(at, half * 0.69 * side, hub * 0.92, start),
        b = polar(at, depth * 0.49 * side, r * 0.925, end);
      t.part(path, "Spoke", mix(a, b), ["trim"], (m) => {
        m.rod("trim", a, b, 0.0022, cuts(m, 6, 4, 3), false);
      });
    } else {
      const sweep = rad(p.spokeSweep),
        split = p.wheel === "split",
        blade = p.wheel === "turbine";
      const a = polar(at, 0, hub * 0.63, start),
        mid = polar(at, 0, r * 0.62, start + sweep * 0.48);
      // Sweep is angular, not a fixed millimetre bend. The width follows
      // the available sector arc, leaving negative space between cast arms.
      const width = ((r * turn) / count) * (blade ? 0.31 : 0.126);
      const b = polar(at, 0, r * 0.94, start + sweep);
      t.part(path, "Spoke", mid, ["rim"], (m) => {
        m.beam("rim", a, mid, depth * 0.92, width);
        if (!split) m.beam("rim", mid, b, depth * 0.92, width * (blade ? 1.29 : 0.72));
      });
      if (split)
        for (const s of sides) {
          const tip = polar(at, 0, r * 0.94, start + sweep + ((s * turn) / count) * 0.16);
          t.part(path + "." + hand(s), "SpokeBranch", mix(mid, tip), ["rim"], (m) => {
            m.beam("rim", mid, tip, depth * 0.76, width * 0.51);
          });
        }
    }
  }
}

/** @param t - Plan. @param w - Hub. @returns Nothing. Rotors have a
 * separate friction band, carrier, slotted-face pattern and fixed calliper.
 * The dots depict dark recesses; they are deliberately not optical holes. */
function brakes(t: Bike, w: Wheel) {
  const { p } = t,
    { id, at, rim } = w,
    front = id === "front",
    brake = front ? p.frontBrake : p.rearBrake;
  if (brake === "drum") {
    t.rod(
      id + ".drum",
      "BrakeDrum",
      "alloy",
      move(at, -w.w - 0.012),
      move(at, w.w + 0.012),
      rim * 0.53,
    );
    return;
  }
  for (const side of sides) {
    if (brake !== "twinDisc" && side !== (front ? -1 : 1)) continue;
    const root = id + "." + hand(side) + "Brake",
      centre = move(at, side * (w.w + 0.014));
    // Keep the friction ring inside the rim. A smaller rear carrier leaves
    // 14% more outer clearance for belt or shaft and the axle bracket.
    const r = ((rim * p.rotorSize) / 100) * (front ? 1 : 0.86);
    t.part(root, "BrakeRotor", centre, ["rotor"], (m) => {
      annulus(m, "rotor", centre, r * 0.68, r, 0.004);
    });
    // Five webs tie the brake band to a raised hub nut. Give them their
    // own occurrences so a ray between them can hit the wheel behind.
    t.rod(
      root + ".carrier",
      "DiscCarrier",
      "hub",
      move(centre, -0.008),
      move(centre, 0.008),
      r * 0.41,
    );
    for (let i = 0; i < 5; i++) {
      const a = (i * turn) / 5;
      const u = polar(centre, 0, r * 0.32, a),
        v = polar(centre, 0, r * 0.74, a + 0.35);
      t.part(root + ".web" + String(i), "CarrierWeb", mix(u, v), ["hub"], (m) => {
        m.beam("hub", u, v, 0.009, 0.018);
      });
      const stud = polar(centre, 0, r * 0.33, a);
      t.rod(
        root + ".stud" + String(i),
        "Stud",
        "trim",
        move(stud, -0.011),
        move(stud, 0.011),
        r * 0.041,
        1,
      );
    }
    if (p.drilled)
      t.part(
        root + ".recesses",
        "RotorPattern",
        centre,
        ["hub"],
        (m) => {
          // Markings on the outboard face only. Never cut sight lines in a disc.
          for (let i = 0; i < 30; i++) {
            const a = (i * turn) / 30,
              v = polar(centre, side * 0.0044, r * (i % 2 ? 0.91 : 0.78), a);
            m.rod("hub", v, move(v, side * 0.0004), r * 0.024, 6);
          }
        },
        0,
      );
    // Put the front calliper behind its axle and the rear one ahead.
    // These are radians from the top, not a point on the road plane.
    const block = polar(centre, side * 0.004, r * 0.91, front ? -1.13 : 0.92);
    t.box(
      root + ".caliper",
      "BrakeCaliper",
      "caliper",
      block,
      [0.047, r * 0.73, r * 0.35],
      2,
      true,
    );
  }
}

/** @param t - Current assembly. @param w - Wheel. @param style - Guard fit.
 * @returns Nothing. A swept crowned strip follows the measured wheel, while
 * the raised trail blade has its own upswept nose and lateral supports. */
export function mudguard(t: Bike, w: Wheel, style: Bike["p"]["frontGuard"]) {
  if (style === "none") return;
  const { r, at, id } = w,
    front = id === "front",
    high = style === "high",
    deep = style === "deep";
  // Arc limits in degrees from the crown, positive towards the nose.
  // The long front skirt trails below the axle; rear valances wrap both
  // sides. A high blade uses the linear offset below instead of this arc.
  const lo = rad(front ? (deep ? -126 : high ? -40 : -78) : deep ? -101 : -49);
  const hi = rad(front ? (deep ? 74 : high ? 59 : 43) : deep ? 101 : 77);
  const radius = r + t.d.gap,
    hw = w.w + 0.014;
  if (style === "shroud") {
    // A low concept bike wraps the fork in two articulated covers. The
    // central running slot still clears the rolling cylinder at its crown.
    for (const s of sides) {
      const x = s * (w.leg + 0.026),
        a = at[2],
        crown = 2 * r + t.d.gap;
      t.shell(
        id + "." + hand(s) + "Shield",
        "ForkShield",
        "panel",
        [x, r + 0.074, a],
        [
          [a - 1.19 * r, r + 0.17, 0.022, 0.07, x * 0.74],
          [a - 0.61 * r, crown - 0.05, 0.044, 0.21, x],
          [a, r + 0.146, 0.059, r * 0.72, x],
          [a + r * 0.54, r + 0.156, 0.048, r * 0.52, x],
          [a + r * 0.94, r + 0.145, 0.016, 0.032, x * 0.92],
        ],
        0.56,
        true,
      );
    }
  }
  // The high blade interpolates in Z to avoid curving back into the tyre.
  const rise = style === "blade" ? 0.05 : 0.022;
  // Normal of the crown only: circular arc around the tyre, or the
  // derivative of the sine-cambered trail blade over a straight Z run.
  // The lips drop vertically and must keep their own hard normals.
  const normal = (t: number, x: number): V => {
    const a = lo + (hi - lo) * t;
    const slope = (2 * rise * x) / hw;
    return high
      ? [slope, 1, (-Math.PI * 0.026 * Math.cos(2 * Math.PI * t)) / r]
      : [slope, Math.cos(a), Math.sin(a)];
  };
  const point = (t: number, x: number): V => {
    const a = lo + (hi - lo) * t;
    // The cross-section is a parabola: no extra rise at x = ±1, 22 mm
    // at the centre (50 mm for a high-ridged blade). The high trail mount
    // moves the assembly up 150 mm, with 26 mm of longitudinal camber.
    const crown = (high ? 0.15 : 0) + rise * (1 - x * x);
    return high
      ? move(at, x * hw, radius + crown + 0.026 * Math.sin(2 * Math.PI * t), r * (t * 2 - 0.63))
      : polar(at, x * hw, radius + crown, a);
  };
  const path = id + ".guard";
  t.part(path, "Mudguard", point(0.5, 0), ["panel"], (m) => {
    const n = curveSamples(m, [20, 32, 40, 52], [12, 16, 20, 24], 8),
      k = curveSamples(m, [4, 8, 10, 14], [4, 4, 4, 6], 2);
    for (let i = 0; i < n; i++) {
      const a = lo + ((hi - lo) * (i + 0.5)) / n;
      for (let j = 0; j < k; j++) {
        const x = (2 * j) / k - 1,
          y = (2 * (j + 1)) / k - 1;
        const u = i / n,
          v = (i + 1) / n;
        const p = point(u, x),
          q = point(u, y),
          end = point(v, y),
          left = point(v, x);
        m.face(
          "panel",
          high ? [0, 1, 0] : [0, Math.cos(a), Math.sin(a)],
          p,
          q,
          end,
          left,
          (corner) =>
            normal(corner === p || corner === q ? u : v, corner === p || corner === left ? x : y),
        );
      }
      for (const s of sides) {
        const h = deep ? 0.073 : 0.014;
        const edge = (j: number) =>
          high
            ? move(point(j / n, s), 0, -h)
            : polar(at, s * hw, radius - h, lo + ((hi - lo) * j) / n);
        m.face("panel", [s, 0, 0], edge(i), edge(i + 1), point((i + 1) / n, s), point(i / n, s));
      }
    }
  });
  for (const s of sides) {
    if (t.p.guardTrim)
      t.part(
        path + "." + hand(s) + "Trim",
        "EdgeTrim",
        point(0.5, s),
        ["trim"],
        (m: Pen) => {
          const n = cuts(m, 28, 14, 8);
          for (let i = 0; i < n; i++)
            m.rod("trim", point(i / n, s), point((i + 1) / n, s), 0.004, 5, false);
        },
        1,
      );
    const from = high
      ? move(at, s * w.leg, r * 1.16, -r * 0.59)
      : move(at, s * (w.w + 0.018), r * 0.19);
    t.rod(
      path + "." + hand(s) + "Brace",
      "FenderBrace",
      "trim",
      from,
      point(high ? 0.06 : front ? 0.39 : 0.65, s),
      0.009,
    );
  }
}

/** @param t - Current assembly. @param w - Independent mounted wheel.
 * @returns Nothing. Geometry stays in a common frame; the hierarchy stores
 * relative datums, and a third contact is never inferred from a spare. */
export function wheel(t: Bike, w: Wheel) {
  t.group(w.id, "Wheel", w.at);
  carcass(t, w);
  rim(t, w);
  brakes(t, w);
  mudguard(t, w, w.id === "front" ? t.p.frontGuard : w.id === "rear" ? t.p.rearGuard : "deep");
}
