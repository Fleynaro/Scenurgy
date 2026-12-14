import type { Aircraft, Paint, Pen, V } from "../mesh";
import { stations } from "./profile";
import { arcs, belly, crown, lod, mix, point, pressureRows, pressure, sheet, sill } from "./skin";
import type { Side, UV } from "./skin";

/** @param a - Current assembly. @returns The exact set of possible band
 * finishes for this livery. Optional hues never acquire spurious hit ranges. */
export function colours(a: Aircraft): Paint[] {
  const p = a.p;
  return [
    "skin",
    "belly",
    ...(p.livery === "solid" ? [] : (["accent"] as const)),
    ...(p.livery === "twin" ? (["stripe"] as const) : []),
    ...(p.livery === "fade" ? (["fade1", "fade2", "fade3"] as const) : []),
  ];
}
/** @param a - Layout. @param m - Active mesh. @param side - Port/starboard.
 * @param t - End station. @param paint - Cap finish. Use a spoke fan, as
 * a grid at zero radius would duplicate the centre and give zero areas. */
function disc(a: Aircraft, m: Pen, side: Side, t: 0 | 1, paint: Paint) {
  const at: V = [0, a.d.section(t).y, a.d.z(t)];
  const n = lod(m, 28, 18, 10);
  for (let i = 0; i < n; i++)
    m.face(
      paint,
      [0, 0, t === 0 ? 1 : -1],
      at,
      point(a, side, t, (2 * i) / n - 1),
      point(a, side, t, (2 * (i + 1)) / n - 1),
    );
}
/** @param a - Current assembly. @param side - Mirrored half.
 * @returns Three curvilinear borders of a windscreen. In this chart u
 * is the distance down from the crown, v the distance aft from the sill.
 * Keep a land fore and aft even at maximum rake. The final .11 of the
 * run carries the rearmost pillar. Side depth clears the cheatline. */
function windscreen(a: Aircraft, side: Side) {
  const p = a.p,
    { start, end } = stations(p),
    length = end - start;
  const low = 0.35 - 0.0038 * p.cockpitHeight;
  const sweep = 0.13 + 0.00135 * p.cockpitRake;
  /** @param u - Crown to outer edge. @param v - Lower to upper edge.
   * @returns Local pressure skin coordinates. Side glass wraps less
   * of the crown than the forward panes of a bubble canopy. */
  function chart(u: number, v: number): UV {
    // Subdivide the bottom border at the outboard post. The first
    // half traverses the nose and the second follows a level side sill.
    const left = u <= 0.5 ? 0.055 + sweep * 2 * u : mix(0.055 + sweep, 0.89, u * 2 - 1);
    const right = 0.32 + 0.57 * u;
    return [
      start + length * mix(left, right, v),
      mix(1 - Math.min(2 * u, 1) * (1 - low), 1 - u * (1 - crown), v),
    ];
  }
  /** @param u - Crown to side. @param v - Forward to rear.
   * @returns Actual contour. A sine arch has zero lift at all external
   * edges. Its centreline tangent is horizontal so both halves meet. */
  function at(u: number, v: number): V {
    const [t, q] = chart(u, v),
      b = point(a, side, t, q);
    const lift =
      p.cockpit === "bubble"
        ? (0.08 + 0.007 * p.canopyRise) *
          a.d.h *
          Math.sin(v * Math.PI) *
          Math.cos((u * Math.PI) / 2)
        : 0;
    return [b[0], b[1] + lift, b[2]];
  }
  return { chart, at };
}

/** @param a - Current layout. @param m - Active mesh. @param side - Half.
 * Three ruled patches close the curved windscreen boundary into adjacent
 * sections. Their shared edges follow the same pressure and door knots.
 * The fourth edge lies on the symmetry plane, against the opposite pane. */
function opening(a: Aircraft, m: Pen, side: Side) {
  const { chart } = windscreen(a, side),
    { start, barrel } = stations(a.p);
  const n = arcs(a, m),
    long = lod(m, 7, 4, 2),
    deep = lod(m, 5, 3, 2);
  const [front, low] = chart(0.5, 0),
    [back] = chart(1, 1);
  sheet(a, m, side, "skin", n, deep, (u, v) => {
    const [t, q] = chart(0.5 * u, 0);
    return [mix(start, t, v), mix(pressure(a, m, 1 - u), q, v)];
  });
  sheet(a, m, side, "skin", n, long, (u, v) => {
    const [t, q] = chart(u, 1);
    return [mix(t, barrel, v), q];
  });
  // Use three zones below the cockpit. Only the centre zone reaches
  // the raked sill. The first zone tapers to a single corner, so
  // include it in the centre quad via an oblique leading boundary.
  sheet(a, m, side, "skin", deep, deep, (u, v) => [
    mix(mix(start, front, v), back, u),
    mix(sill, low, v),
  ]);
  // Preserve the angular knots on the barrel while distributing them
  // across the upper and lower rear pillar at its leading end.
  const steps = pressureRows(m) * a.p.decks;
  const seam = mix(sill, crown, 0.5);
  sheet(a, m, side, "skin", long, steps / 2, (u, v) => [
    mix(back, barrel, u),
    mix(sill, mix(low, seam, u), v),
  ]);
  sheet(a, m, side, "skin", long, steps / 2, (u, v) => [
    mix(back, barrel, u),
    mix(mix(low, seam, u), crown, v),
  ]);
  belly(a, side, m, start, back, deep);
  belly(a, side, m, back, barrel, long);
}
/** @param a - Layout. @param side - Mirrored half. @param name - Stable
 * side suffix. A windscreen is a genuine skin replacement. For an open
 * cockpit omit the glass while retaining the padded windbreak edge. */
function glazing(a: Aircraft, side: Side, name: string) {
  const { p } = a,
    { at } = windscreen(a, side);
  const count = p.cockpit === "panorama" || p.cockpit === "open" ? 1 : p.cockpitPanes;
  const rim = 0.028 + 0.0006 * p.frameWidth;
  for (let i = 0; i < count; i++) {
    const id = "cockpit." + name + "Panel" + String(i);
    const center = at((i + 0.5) / count, 0.5);
    /** @param m - Requested mesh. @param finish - Frame or pane.
     * @param left - Panel start. @param right - Panel end.
     * @param bottom - Forward boundary. @param top - Aft boundary.
     * @param x - Arc resolution. @param y - Chord resolution. */
    function band(
      m: Pen,
      finish: Paint,
      left: number,
      right: number,
      bottom: number,
      top: number,
      x: number,
      y: number,
    ) {
      m.grid(
        finish,
        x,
        y,
        (u, v) => at((i + mix(left, right, u)) / count, mix(bottom, top, v)),
        (u) => [(side * (i + u)) / count, 1 - (i + u) / count, 0.55],
      );
    }
    // Use even counts so the sill bend at half the total sweep is
    // always sampled. An odd number would cut across the corner
    // whenever the bend falls inside a pane instead of on a post.
    const steps = (m: Pen) => 2 * Math.ceil(lod(m, 8, 5, 3) / count);
    const gap = rim * 0.65;
    a.add(id, "WindshieldFrame", center, [p.cockpitFrame], (m) => {
      const x = steps(m),
        y = lod(m, 5, 3, 2);
      // Split rails at both stiles. The transparent patch then has the
      // exact same samples as its neighbours, including both corners.
      for (const [left, right, n] of [
        [0, gap, 1],
        [gap, 1 - gap, x],
        [1 - gap, 1, 1],
      ] as const) {
        band(m, p.cockpitFrame, left, right, 0, rim, n, 1);
        band(m, p.cockpitFrame, left, right, 1 - rim, 1, n, 1);
      }
      band(m, p.cockpitFrame, 0, gap, rim, 1 - rim, 1, y);
      band(m, p.cockpitFrame, 1 - gap, 1, rim, 1 - rim, 1, y);
    });
    if (p.cockpit !== "open")
      a.add(id + ".pane", "Windshield", center, ["glass"], (m) => {
        band(m, "glass", gap, 1 - gap, rim, 1 - rim, steps(m), lod(m, 5, 3, 2));
      });
  }
}
/** @param a - Resolved assembly. Build the nose shoulder, aperture and
 * pressure cap. Sample more densely near the tip where dr/dt is largest. */
export function nose(a: Aircraft) {
  const { p, d } = a,
    { start, barrel } = stations(p);
  const flight = p.cockpit !== "none",
    limit = flight ? start : barrel;
  const line = limit * 0.71,
    trim = line * 0.013;
  if (flight) {
    a.add("cockpit", "Cockpit", [0, d.cy, d.z(start)], [], () => {}, -1);
    glazing(a, -1, "left");
    glazing(a, 1, "right");
  }
  a.add("body.nose", "NoseCone", [0, d.section(0).y, d.nose], [p.noseCap], (m) => {
    for (const side of [-1, 1] as const) {
      const n = lod(m, 10, 6, 4);
      disc(a, m, side, 0, p.noseCap);
      for (let i = 0; i < n; i++) {
        // Quadratic spacing preserves roundness even with a flat spinner seat.
        const lo = line * (i / n) ** 2,
          hi = line * ((i + 1) / n) ** 2;
        sheet(a, m, side, p.noseCap, 1, arcs(a, m), (u, v) => [mix(lo, hi, u), pressure(a, m, v)]);
        belly(a, side, m, lo, hi, 1, true);
      }
    }
  });
  if (p.noseSeam)
    a.add("body.nose.seal", "PanelSeal", [0, d.section(line).y, d.z(line)], ["seam"], (m) => {
      for (const side of [-1, 1] as const) {
        sheet(a, m, side, "seam", 1, arcs(a, m), (u, v) => [line + trim * u, pressure(a, m, v)]);
        sheet(a, m, side, "seam", 1, lod(m, 11, 7, 4), (u, v) => [
          line + trim * u,
          mix(-1, sill, v),
        ]);
      }
    });
  const lo = p.noseSeam ? line + trim : line;
  a.add("body.fore", "Forebody", [0, d.cy, d.z(limit)], colours(a), (m) => {
    for (const side of [-1, 1] as const) {
      const n = lod(m, 4, 3, 2);
      sheet(a, m, side, "skin", n, arcs(a, m), (u, v) => [mix(lo, limit, u), pressure(a, m, v)]);
      belly(a, side, m, lo, limit, n);
      if (flight) opening(a, m, side);
    }
  });
}
/** True keel hinge shared by the builder and its optional live control. */
export const rampAnchor = (a: Aircraft): V => [0, a.d.cy - a.d.h, a.d.z(stations(a.p).tail)];
export const rampTravel = (-100 * Math.PI) / 320;

/** @param a - Resolved assembly. The cargo ramp is the actual ventral
 * part of the tail, rotated about X. The remainder never covers the hole.
 * The final segment retains a closed service cap even on a narrow boom. */
export function tail(a: Aircraft) {
  const { p, d } = a,
    { tail } = stations(p);
  const end = tail + (1 - tail) * (0.19 + 0.0037 * p.rampLength);
  const n = (m: Pen) => lod(m, 9, 5, 3);
  a.add("body.aft", "Afterbody", [0, d.cy, d.z(tail)], [...colours(a), "metal"], (m) => {
    for (const side of [-1, 1] as const) {
      const steps = n(m);
      for (const [lo, hi] of [
        [tail, end],
        [end, 1],
      ] as const) {
        sheet(a, m, side, "skin", steps, arcs(a, m), (u, v) => [mix(lo, hi, u), pressure(a, m, v)]);
        belly(a, side, m, lo, hi, steps, false, p.ramp && lo === tail);
      }
      disc(a, m, side, 1, "metal");
    }
  });
  if (!p.ramp) return;
  const id = "body.aft.ramp",
    hinge = rampAnchor(a);
  const angle = (-p.rampOpen * Math.PI) / 320,
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  /** @param side - Ramp half. @param u - Aft fraction. @param v - Across.
   * @returns Rigid rotation of the lower hull about its leading keel. */
  function move(side: Side, u: number, v: number): V {
    const [x, y, z] = point(a, side, mix(tail, end, u), mix(-1, -0.78 + 0.0016 * p.bellyLine, v));
    return [
      x,
      hinge[1] + cs * (y - hinge[1]) - sn * (z - hinge[2]),
      hinge[2] + sn * (y - hinge[1]) + cs * (z - hinge[2]),
    ];
  }
  a.add(id, "CargoRamp", move(1, 0.5, 0), ["belly"], (m) => {
    for (const side of [-1, 1] as const)
      m.grid(
        "belly",
        n(m),
        lod(m, 5, 3, 2),
        (u, v) => move(side, u, v),
        () => [side * 0.25, -cs, -sn],
      );
  });
  a.joint(id, hinge, [1, 0, 0]);
}
