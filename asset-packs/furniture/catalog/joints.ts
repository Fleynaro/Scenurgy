import { type Stock, type V } from "./stock";
import { row, side, sides, type Workshop } from "./workshop";

/** Turning depth controls the lathe profile, gauge the support diameter;
 * changing a stain can never select a different leg topology. */
interface Turning {
  readonly gauge: number;
  readonly taper: number;
  readonly turn: number;
}
/** @param work - Assembly. @param p - Machining controls. @param span - Full
 * centreline footprint at the top, height and depth. @param radius - Nominal
 * top radius. @param splay - Additional footprint in units of post height.
 * @param stock - Surface. @param origin - Bottom-centre offset. @param prefix -
 * Semantic occurrence prefix. Each end is cut level with floor or substrate. */
export function legs(
  work: Workshop,
  p: Turning,
  [w, h, d]: V,
  radius: number,
  splay = 0,
  stock: Stock = "wood",
  origin: V = [0, 0, 0],
  prefix = "body",
) {
  for (const x of sides)
    for (const z of sides) {
      const id = prefix + "." + side(x) + (z > 0 ? ".front" : ".back");
      const top: V = [origin[0] + (x * w) / 2, origin[1] + h, origin[2] + (z * d) / 2];
      const bottom: V = [top[0] + x * splay * h, origin[1], top[2] + z * splay * h];
      const shrink = 1 - 0.54 * p.taper;
      work.rod(
        "leg." + id,
        stock,
        bottom,
        top,
        radius * p.gauge * shrink,
        1 / shrink,
        p.turn,
        2,
        true,
      );
      work.foot(id, bottom);
    }
}
/** @param work - Assembly. @param n - Repetition count. @param w - Full panel pitch.
 * @param y - Height. @param z - Front-plane centre. @param size - Button radius.
 * @param prefix - Row address. @param stock - Contrast material. A stub normal
 * to the panel terminates just below the cloth to avoid a floating fitting. */
export function studs(
  work: Workshop,
  n: number,
  w: number,
  y: number,
  z: number,
  size: number,
  prefix = "panel",
  stock: Stock = "metal",
) {
  row(n, w / 2, (x, i) => {
    work.rod(
      "button." + prefix + "." + String(i),
      stock,
      [x, y, z - size],
      [x, y, z + size * 0.35],
      size,
      0.86,
      0,
      0,
    );
  });
}
/** @param b - Assembly. @param p - Back dimensions. A crest follows a
 * parabola; each individual spindle terminates at the local crest height,
 * not an independent flat top that would protrude at either corner. */
export function arch(
  b: Workshop,
  p: {
    width: number;
    seat: number;
    height: number;
    rise: number;
    lean: number;
    z: number;
    n: number;
    radius: number;
    turn: number;
  },
) {
  const { width, seat, height, rise, lean, z, n, radius, turn } = p;
  const y = (t: number) => height - rise * t * t;
  const point = (t: number): V => [(width * t) / 2, y(t), z - lean * (y(t) - seat)];
  const line = Array.from({ length: 13 }, (_, i) => point(i / 6 - 1));
  b.bend("crest.bow", "wood", line, radius * 1.65);
  row(n, width / 2, (x, i) => {
    const t = (x * 2) / width;
    b.rod(
      "spindle." + String(i),
      "wood",
      [x * 0.92, seat, z],
      point(t),
      radius * (i === 0 || i === n - 1 ? 1.45 : 1),
      0.91,
      turn,
    );
  });
}
/** @param b - Assembly. @param p - Individual seat and paired bent support arms.
 * The rear stile lands above the leg mortise, not at the cushion's edge. */
export function arms(
  b: Workshop,
  p: {
    x: number;
    z: number;
    span: number;
    bottom: number;
    top: number;
    radius: number;
    turn: number;
    stock?: Stock;
  },
) {
  const { x, z, span, bottom, top, radius, turn, stock = "wood" } = p;
  for (const sign of sides) {
    for (const end of sides) {
      const at = z + end * span * 0.41;
      b.rod(
        "stile." + side(sign) + "." + side(end),
        stock,
        [x * sign, bottom, at],
        [x * sign, top, at],
        radius,
        1,
        turn,
      );
    }
    b.board(
      "arm." + side(sign),
      stock,
      [x * sign, top, z],
      [radius * 3.5, radius * 1.8, span],
      [0, 0, 0],
      2,
      0.46,
    );
  }
}
/** @param b - Workshop. @param p - Plane centres, number of slats and total depth.
 * A pitch of d/n keeps the full width constant when the count changes. */
export function planks(
  b: Workshop,
  p: {
    prefix: string;
    w: number;
    d: number;
    y: number;
    t: number;
    n: number;
    gap: number;
    z?: number;
    stock?: Stock;
  },
) {
  const { prefix, w, d, y, t, n, gap, z = 0, stock = "inset" } = p;
  const pitch = d / n;
  row(n, (d - pitch) / 2, (at, i) => {
    b.board("plank." + prefix + "." + String(i), stock, [0, y, at + z], [w, t, pitch * (1 - gap)]);
  });
}
/** @param b - Assembly. @param y - Lowest plane. @param w - Distance between
 * rocker axes. @param d - Full runner length. @param rise - Sagitta. @param r -
 * Runner radius. The tangent segment at the bottom keeps both contacts on Y=0. */
export function runners(b: Workshop, y: number, w: number, d: number, rise: number, r: number) {
  for (const s of sides) {
    const x = (s * w) / 2;
    // An odd segment count yields a genuinely horizontal centre chord.
    const points = Array.from({ length: 14 }, (_, i): V => {
      const t = (2 * i - 13) / 13;
      return [x, y + r + rise * (t * t - 1 / 169), (t * d) / 2];
    });
    b.bend("rocker." + side(s), "wood", points, r);
    b.foot(side(s), [x, y, 0]);
  }
}

/** @param b - Assembly. @param p - Ordered seat bays and split upholstery.
 * The back shares each seat's centreline; subtract the central seam from
 * every pitch instead of accumulating rounding errors across multiple bays. */
export function couch(
  b: Workshop,
  p: {
    n: number;
    w: number;
    d: number;
    h: number;
    arm: number;
    feet: number;
    seat: number;
    loft: number;
    back: number;
    gap: number;
    buttons: number;
  },
) {
  const { n, w, d, h, arm, feet, seat, loft, back, gap, buttons } = p,
    t = h * 0.135,
    base = seat - t;
  b.board("rail.plinth", "inset", [0, feet + h * 0.026, 0], [w * 0.97, h * 0.057, d * 0.95]);
  b.pad(
    "base.deck",
    "fabric",
    [0, (base + feet + h * 0.04) / 2, 0],
    [w, base - feet - h * 0.04, d],
    [0, 0, 0],
    0.09,
  );
  const pitch = (w - 2 * arm) / n;
  row(n, (w - 2 * arm - pitch) / 2, (x, i) => {
    const width = pitch * (1 - gap),
      id = String(i);
    b.pad(
      "seat." + id,
      "fabric",
      [x, seat - t / 2, back / 2],
      [width, t, d - back],
      [0, 0, 0],
      loft,
    );
    b.pad(
      "back." + id,
      "fabric",
      [x, (h + base) / 2, (back - d) / 2],
      [width, h - base, back],
      [0, 0, 0],
      loft * 0.76,
    );
    b.board(
      "welt." + id,
      "trim",
      [x, base + t * 0.32, d / 2],
      [width * 0.79, t * 0.062, t * 0.043],
      [0, 0, 0],
      1,
    );
    // Tack centres stay away from the rounded ends of the back cushion.
    row(buttons, width * 0.26, (offset, j) => {
      const z = back - d / 2,
        y = (h + seat) / 2,
        r = Math.min(width, t) * 0.085;
      b.rod(
        "button." + id + "." + String(j),
        "trim",
        [x + offset, y, z - r],
        [x + offset, y, z + r * 0.42],
        r,
        0.85,
        0,
        0,
      );
    });
    b.mount("seat." + id, [x, seat, back / 2]);
  });
}
/** @param b - Workshop. @param p - Outside bed envelope and plank profile.
 * The clear mattress sits between the two side rails at a known deck height.
 * Repeat the same construction at another elevation to create a real bunk. */
export function bedFrame(
  b: Workshop,
  p: { id: string; w: number; d: number; y: number; t: number; slats: number },
) {
  const { id, w, d, y, t, slats } = p;
  for (const s of sides) {
    b.board("rail." + id + "." + side(s), "wood", [(s * (w - t)) / 2, y - t, 0], [t, 2 * t, d]);
    b.board(
      "apron." + id + "." + side(s),
      "inset",
      [0, y - t, (s * (d - t)) / 2],
      [w - 2 * t, 2 * t, t],
    );
  }
  const pitch = (d - 2 * t) / slats;
  row(slats, (d - 2 * t - pitch) / 2, (z, i) => {
    b.board(
      "slat." + id + "." + String(i),
      "inset",
      [0, y - t * 0.37, z],
      [w - t, t * 0.74, pitch * 0.8],
      [0, 0, 0],
      1,
    );
  });
}
/** @param b - Assembly. @param p - Bed clearance, mattress thickness and linen.
 * Bedding is fixed to a horizontal deck: blankets occupy a controllable
 * fraction from the foot, leaving a head zone for separate pillows. */
export function bedding(
  b: Workshop,
  p: {
    id: string;
    w: number;
    d: number;
    y: number;
    t: number;
    pillows: number;
    blanket: number;
    loft: number;
  },
) {
  const { id, w, d, y, t, pillows, blanket, loft } = p,
    top = y + t;
  b.pad("mattress." + id, "fabric", [0, y + t / 2, 0], [w, t, d], [0, 0, 0], 0.095);
  b.board(
    "welt." + id,
    "trim",
    [0, y + t * 0.46, 0],
    [w * 1.004, t * 0.05, d * 1.004],
    [0, 0, 0],
    1,
    0.1,
  );
  if (blanket > 0) {
    const area = d * blanket,
      fold = Math.min(area * 0.28, 0.15 * d);
    b.pad(
      "blanket." + id,
      "trim",
      [0, top + t * 0.12, (d - area) / 2],
      [w * 1.012, t * 0.28, area],
      [0, 0, 0],
      0.13,
    );
    b.pad(
      "fold." + id,
      "fabric",
      [0, top + t * 0.31, d / 2 - area + fold / 2],
      [w, t * 0.16, fold],
      [0, 0, 0],
      0.14,
    );
  }
  if (pillows > 0) {
    const width = (w * 0.88) / pillows;
    row(pillows, (w * 0.88 - width) / 2, (x, i) => {
      b.pad(
        "pillow." + id + "." + String(i),
        "fabric",
        [x, top + t * 0.31, -d * 0.36],
        [width * 0.94, t * 0.72, d * 0.21],
        [0, 0, 0],
        loft,
      );
    });
  }
  b.mount("bed." + id, [0, top, 0]);
}

/** @param b - Assembly. @param w - Side rail spacing. @param y - Upper datum.
 * @param d - End rail spacing. @param h - Fascia height. @param t - Board
 * thickness. @param x - Optional centre offset for asymmetric work tops. */
export function apron(b: Workshop, w: number, y: number, d: number, h: number, t: number, x = 0) {
  for (const s of sides) {
    b.board("apron.long." + side(s), "wood", [x, y - h / 2, (s * d) / 2], [w, h, t]);
    b.board("apron.end." + side(s), "wood", [x + (s * w) / 2, y - h / 2, 0], [t, h, d]);
  }
}
/** @param b - Assembly. @param id - Host occurrence. @param at - Front surface.
 * @param w - Bar length. @param r - Handle radius. Supports a single knob for
 * small faces or two short bosses joined by a shared gripping bar. */
export function pull(b: Workshop, id: string, [x, y, z]: V, w: number, r: number) {
  if (w === 0) {
    b.rod("knob." + id, "metal", [x, y, z - r / 2], [x, y, z + 2 * r], r, 1.28, 0.4, 1);
    return;
  }
  for (const s of sides)
    b.rod(
      "boss." + id + "." + side(s),
      "metal",
      [x + (s * w) / 2, y, z - r],
      [x + (s * w) / 2, y, z + 3 * r],
      r * 0.86,
      1,
      0,
      1,
    );
  b.rod(
    "handle." + id,
    "metal",
    [x - w * 0.57, y, z + 3 * r],
    [x + w * 0.57, y, z + 3 * r],
    r,
    1,
    0,
    1,
  );
}
/** @param b - Assembly. @param id - Drawer address. @param at - Centre of
 * the front, excluding its thickness. @param size - Front width, height
 * and usable depth. @param projection - Fraction of allowed travel.
 * @param grip - Fractional bar length; zero fits a single pull knob.
 * Four sides and bottom leave the visible interior genuinely empty. */
export function drawer(
  b: Workshop,
  id: string,
  [x, y, z]: V,
  [w, h, d]: V,
  projection: number,
  grip: number,
) {
  const t = Math.min(w * 0.082, h * 0.14, d * 0.08),
    face = z + d * projection;
  b.board("drawer." + id, "inset", [x, y, face], [w, h, t * 1.45]);
  b.board(
    "panel.drawer." + id,
    "wood",
    [x, y, face + t * 0.72],
    [w * 0.9, h * 0.77, t * 0.32],
    [0, 0, 0],
    1,
  );
  pull(b, id, [x, y, face + t * 0.85], w * grip, Math.min(0.014, h * 0.086, w * 0.049));
  // Interior stock is visible only if pulled out. A closed drawer carries
  // no fictitious visible sides or hidden handfuls of triangles.
  if (projection === 0) return;
  for (const s of sides)
    b.board(
      "liner." + id + "." + side(s),
      "wood",
      [x + s * (w / 2 - t), y, face - d / 2],
      [t, h * 0.87, d],
    );
  b.board("liner." + id + ".back", "wood", [x, y, face - d], [w - t, h * 0.87, t]);
  b.board("bottom." + id, "inset", [x, y - h * 0.38, face - d / 2], [w - t, t, d]);
}
/** @param b - Assembly. @param p - Mirror plane centre and full frame span.
 * The opaque silvered panel is not a window or a ray-traced reflection. */
export function framedMirror(
  b: Workshop,
  p: { x: number; y: number; z: number; w: number; h: number; t: number; stock: Stock },
) {
  const { x, y, z, w, h, t, stock } = p;
  b.board("mirror.silver", "mirror", [x, y, z], [w - t, h - t, t * 0.4]);
  for (const s of sides) {
    b.board("stile.mirror." + side(s), stock, [x + (s * (w - t)) / 2, y, z], [t, h, t]);
    b.board("rail.mirror." + side(s), stock, [x, y + (s * (h - t)) / 2, z], [w - 2 * t, t, t]);
  }
}
