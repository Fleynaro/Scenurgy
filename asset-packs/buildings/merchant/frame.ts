import { course } from "../houses/interior/period";
import type { Draft, Finish, V } from "../houses/draft";
import type { TradeProfile } from "./profile";

/** A shared drawing board for each elevation. The sign of the longitudinal
 * axis is fixed by the outward normal, not the observer. Returns mirror only
 * the layout, never the handedness of the pane winding. */
export class Elevation {
  /** Outward direction in building axes. */ readonly out: V;
  /** @param d - Current LOD only. @param axis - 0 front, 1 right, 2 back, 3 left.
   * @param origin - Midpoint at grade on this wall, including the jetty. */
  constructor(
    readonly d: Draft,
    readonly axis: number,
    readonly origin: V,
  ) {
    this.out =
      axis === 0 ? [0, 0, 1] : axis === 1 ? [1, 0, 0] : axis === 2 ? [0, 0, -1] : [-1, 0, 0];
  }
  /** @param u - Along the facade. @param y - Elevation. @param z - Relief.
   * @returns Local XYZ metres. Dot(right,normal)=0 by construction. */
  at(u: number, y: number, z: number): V {
    const [x, , w] = this.out;
    return [this.origin[0] + u * w + z * x, y, this.origin[2] + z * w - u * x];
  }
  /** @param id - Stable board or pane. @param finish - Stock key.
   * @param u - Tangential centre. @param y - Elevation centre. @param z - Back face.
   * @param width - Clear width. @param height - Clear rise. @param gauge - Positive relief
   * where silhouette needs real stock. @param type - Construction role. */
  panel(
    id: string,
    finish: Finish,
    u: number,
    y: number,
    z: number,
    width: number,
    height: number,
    gauge = 0,
    type = "VerticalStud",
  ) {
    if (gauge > 0) {
      this.d.box(
        id,
        type,
        finish,
        this.at(u, y, z + gauge / 2),
        this.axis % 2 ? [gauge, height, width] : [width, height, gauge],
      );
      return;
    }
    const a = u - width / 2,
      b = u + width / 2,
      lo = y - height / 2,
      hi = y + height / 2;
    this.d.face(id, type, finish, this.out, [
      this.at(a, lo, z),
      this.at(b, lo, z),
      this.at(b, hi, z),
      this.at(a, hi, z),
    ]);
  }
  /** @param id - Stable diagonal. @param u - Initial tangent. @param y - Foot.
   * @param v - Final tangent. @param t - Head. @param z - Board face.
   * @param breadth - In-plane section. @param finish - Face material.
   * Miter the board in its own plane by rotating the direction a quarter
   * turn. This retains the angle on a 2-triangle Far brace. */
  brace(
    id: string,
    u: number,
    y: number,
    v: number,
    t: number,
    z: number,
    breadth: number,
    finish: Finish = "beam",
  ) {
    const half = breadth / (2 * Math.hypot(v - u, t - y));
    const a = (t - y) * half,
      b = (u - v) * half;
    this.d.face(id, "Brace", finish, this.out, [
      this.at(u - a, y - b, z),
      this.at(v - a, t - b, z),
      this.at(v + a, t + b, z),
      this.at(u + a, y + b, z),
    ]);
  }
}

/** A seated light or full-height passage in a straight wall. */
export interface Opening {
  /** Centre on the wall tangent. */ readonly u: number;
  /** Sill in metres above street grade. */ readonly sill: number;
  /** Glazed span. */ readonly width: number;
  /** Pane height. */ readonly height: number;
  /** Omit glazing when inserting the entrance header separately. */ readonly passage?: boolean;
}

/** @param e - Existing facade board. @param id - Stable row prefix.
 * @param left - Low station. @param right - High station. @param y - Base.
 * @param top - Ceiling. @param holes - Lights and passages in tangent coordinates.
 * @param gauge - Inward thickness. @returns Nothing. Sort by station so
 * either entrance hand and either inn parlour scheme use the same cuts. */
export function occupiedWall(
  e: Elevation,
  id: string,
  left: number,
  right: number,
  y: number,
  top: number,
  holes: readonly Opening[],
  gauge: number,
) {
  const strip = (a: number, b: number, low: number, high: number) => {
    course(
      e.d,
      id + ".fabric",
      e.axis,
      e.origin,
      y < 1 ? "stone" : "plaster",
      a,
      b,
      low,
      high,
      gauge,
    );
  };
  let start = left;
  for (const [i, o] of [...holes].sort((a, b) => a.u - b.u).entries()) {
    const a = o.u - o.width / 2,
      b = o.u + o.width / 2;
    if (a < start - 0.0001 || b > right + 0.0001) throw RangeError("Overlapping trade openings");
    strip(start, a, y, top);
    if (!o.passage) {
      const key = id + ".light" + String(i);
      strip(a, b, y, o.sill);
      strip(a, b, o.sill + o.height, top);
      e.panel(
        key + ".pane",
        "glass",
        o.u,
        o.sill + o.height / 2,
        -0.034,
        o.width,
        o.height,
        0.019,
        "WindowPane",
      );
      for (const s of [-1, 1]) {
        e.panel(
          key + ".post" + String(s),
          "beam",
          o.u + (s * o.width) / 2,
          o.sill + o.height / 2,
          -0.08,
          0.085,
          o.height + 0.15,
          0.14,
          "WindowFrame",
        );
        e.panel(
          key + ".rail" + String(s),
          "beam",
          o.u,
          o.sill + (s > 0 ? o.height : 0),
          -0.08,
          o.width - 0.085,
          0.076,
          0.14,
          "WindowFrame",
        );
      }
    }
    start = b;
  }
  strip(start, right, y, top);
}

/** @param side - Board coordinates. @param p - Derived horizontal proportions.
 * @param id - Unique row name. @param span - Upper storey width incl. jetty.
 * @param n - Structural bays. @param level - Elevation index, starting at one.
 * Keep all braces below the sill: a large timber X across a light is not a frame. */
function run(side: Elevation, p: TradeProfile, id: string, span: number, n: number, level: number) {
  const d = side.d,
    near = d.level === 0,
    far = d.level === 2;
  const y = level * p.storeyHeight,
    pitch = span / n,
    left = -span / 2;
  const close = p.joinery === "close",
    plain = p.joinery === "plain";
  const sill = y + (plain ? 1.16 : close ? 0.89 : 1.012),
    head = y + p.storeyHeight - (plain ? 0.78 : close ? 0.5 : 0.658);
  const window = Math.min(plain ? 0.835 : close ? 1.27 : 1.04, pitch * (p.shutters ? 0.39 : 0.54));
  // Edge posts align between floors, even if a shutter is suppressed. The
  // rear and flanks keep the same bays, but drop latch hardware at distance.
  const holes: Opening[] = [];
  const frame = near ? 0.062 : 0;
  side.panel(id + ".rail", "beam", 0, y + 0.088, 0.008, span, 0.176, frame, "TieBeam");
  side.panel(id + ".sill", "beam", 0, sill - 0.068, 0.012, span, 0.125);
  if (!far) side.panel(id + ".lintel", "beam", 0, head + 0.061, 0.013, span, 0.117);
  for (let k = 0; k <= n; k++) {
    const x = left + pitch * k;
    const post = x + (k === 0 ? 0.066 : k === n ? -0.066 : 0);
    side.panel(
      id + ".post." + String(k),
      "beam",
      post,
      y + p.storeyHeight / 2,
      0.023,
      0.137,
      p.storeyHeight,
      frame,
    );
    if (k === n) continue;
    const name = id + ".bay." + String(k);
    const mid = x + pitch / 2,
      h = head - sill,
      bottom = y + 0.185;
    const reverse = k < n / 2 !== (level % 2 === 1);
    // Service lofts trade glazing for braced storage walls. Preserve every
    // blind bay in Far so that the skyline never gains fictitious windows.
    const blind =
      (n > 2 && (plain || side.axis !== 0) && (k + level + side.axis) % 3 === 0) ||
      (close && n >= 4 && k === 1 && side.axis === 0);
    if (blind) {
      side.brace(name + ".rake", x + 0.114, bottom, x + pitch - 0.114, head + 0.1, 0.024, 0.151);
      if (!plain)
        side.brace(
          name + ".return",
          x + pitch - 0.114,
          bottom,
          x + 0.114,
          head + 0.1,
          0.025,
          0.122,
        );
      continue;
    }
    if (close) {
      for (const s of [-1, 1])
        side.panel(
          name + (s < 0 ? ".studL" : ".studR"),
          "beam",
          mid + s * pitch * 0.188,
          (bottom + sill) / 2,
          0.023,
          0.11,
          sill - bottom,
        );
    } else if (!far || k === 0 || k === n - 1) {
      const from = 0.134,
        to = pitch - 0.134;
      side.brace(
        name + ".strut",
        x + (reverse ? from : to),
        bottom,
        x + (reverse ? to : from),
        sill - 0.11,
        0.021,
        0.105,
      );
      if (!far && !plain)
        side.brace(
          name + ".cross",
          x + (reverse ? to : from),
          bottom,
          x + (reverse ? from : to),
          sill - 0.11,
          0.022,
          0.09,
        );
    }
    // Occupied bays collect apertures before cutting the whole storey. Only
    // closed fronts need a backing case behind their leaded lights.
    if (p.interior) holes.push({ u: mid, sill, width: window, height: h });
    else
      side.panel(
        name + ".case",
        "beam",
        mid,
        (head + sill) / 2,
        0.014,
        window + 0.14,
        h + 0.07,
        near ? 0.041 : 0,
        "WindowFrame",
      );
    if (!p.interior)
      side.panel(name + ".pane", "glass", mid, (head + sill) / 2, 0.057, window, h, 0, "GlassPane");
    if (!far || (p.shutters && side.axis === 0)) {
      side.panel(name + ".mullion", "trim", mid, sill + h / 2, 0.06, 0.062, h, 0, "WindowFrame");
      if (!plain)
        side.panel(
          name + ".transom",
          "trim",
          mid,
          sill + h * 0.64,
          0.061,
          window,
          0.054,
          0,
          "WindowFrame",
        );
      if (p.shutters) {
        for (const sign of [-1, 1]) {
          const wing = window * 0.44,
            centre = mid + sign * (window / 2 + 0.077 + wing / 2);
          const s = name + ".shutter." + (sign < 0 ? "l" : "r");
          side.panel(
            s,
            "accent",
            centre,
            sill + h / 2,
            0.018,
            wing,
            h,
            near || (!far && side.axis === 0) ? 0.042 : 0,
            "Shutter",
          );
          if (near)
            for (const hinge of [0.17, 0.81])
              side.panel(
                s + (hinge < 0.5 ? ".foot" : ".head"),
                "metal",
                centre,
                sill + hinge * h,
                0.064,
                wing * 0.82,
                0.042,
                0,
                "Hinge",
              );
        }
      }
    }
    if (near) {
      side.panel(
        name + ".ledge",
        "wood",
        mid,
        sill - 0.049,
        0.032,
        window + 0.24,
        0.084,
        0.105,
        "WindowSill",
      );
      if (side.axis === 0 && !plain) {
        // Small diamond lights occupy the top portion, independent of the
        // structural struts. The meeting point belongs to the transom.
        for (const s of [-1, 1]) {
          const u = mid + s * window * 0.25;
          side.brace(
            name + ".lead." + String(s < 0 ? 0 : 1),
            u,
            head,
            u + s * window * 0.222,
            sill + h * 0.66,
            0.064,
            0.021,
            "metal",
          );
          side.brace(
            name + ".lead." + String(s < 0 ? 2 : 3),
            u,
            head,
            u - s * window * 0.222,
            sill + h * 0.66,
            0.064,
            0.021,
            "metal",
          );
        }
      }
    }
  }
  if (p.interior) {
    const edge = span / 2 - (side.axis % 2 ? 0.2 : 0);
    occupiedWall(side, id, -edge, edge, y, y + p.storeyHeight, holes, 0.2);
  }
}
/** @param d - Current drawing. @param p - Upper stock.
 * @returns Upper plan dimensions; the overhang is measured from the base,
 * not accumulated once per storey. */
export function frame(d: Draft, p: TradeProfile) {
  const x = p.houseX,
    z = p.houseZ,
    r = p.storeyHeight;
  const width = p.houseWidth + 2 * p.jetty,
    depth = p.houseDepth + 2 * p.jetty;
  const h = (p.floors - 1) * r;
  if (!p.interior)
    d.box("frame.infill", "ExteriorWall", "plaster", [x, r + h / 2, z], [width, h, depth], {
      solid: true,
    });
  const elevations = [
    new Elevation(d, 0, [x, 0, z + depth / 2]),
    new Elevation(d, 1, [x + width / 2, 0, z]),
    new Elevation(d, 2, [x, 0, z - depth / 2]),
    new Elevation(d, 3, [x - width / 2, 0, z]),
  ];
  for (const side of elevations) {
    const span = side.axis % 2 ? depth : width;
    const count = side.axis % 2 ? Math.max(2, Math.round(span / 2.61)) : p.bays;
    const id = "frame.side." + String(side.axis);
    for (let level = 1; level < p.floors; level++)
      run(side, p, id + ".level." + String(level), span, count, level);
    if (d.level < 2 && p.jetty > 0.055)
      for (let i = 0; i <= count; i++) {
        const t = (i / count - 0.5) * (span - 0.4);
        d.beam(
          id + ".corbel." + String(i),
          "Brace",
          "beam",
          side.at(t, r - 0.32, -p.jetty - 0.025),
          side.at(t, r - 0.013, 0.012),
          0.105,
          0.13,
        );
      }
  }
  return { width, depth, elevations };
}
