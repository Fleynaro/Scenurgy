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
  // Leave a quarter of the tray on its runners at the maximum extension.
  // Existing initial projections fit this physical range without migration.
  const limit = 0.75;
  const idPath = id.split(".");
  const build = () => {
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
    // Only post-build-capable trays retain the lining when closed. The
    // front hides real side boards; they emerge together as the assembly slides.
    if (projection === 0 && !b.interactive) return;
    for (const s of sides)
      b.board(
        "liner." + id + "." + side(s),
        "wood",
        [x + s * (w / 2 - t), y, face - d / 2],
        [t, h * 0.87, d],
      );
    b.board("liner." + id + ".back", "wood", [x, y, face - d], [w - t, h * 0.87, t]);
    b.board("bottom." + id, "inset", [x, y - h * 0.38, face - d / 2], [w - t, t, d]);
  };
  if (!b.interactive) {
    build();
    return;
  }
  b.moving(
    {
      id: "open",
      label: "Drawer opening",
      path: ["drawer", ...idPath],
      initial: projection / limit,
      durationTicks: 30,
      motion: { kind: "translate", delta: [0, 0, d * limit] },
    },
    build,
  );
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

/** @param b - Assembly. @param p - Outside case width/depth, bottom datum,
 * upper datum and wall thickness. A grounded carcass bears on its kick board;
 * an elevated one must be supported separately by the item's legs. */
export function cabinet(
  b: Workshop,
  p: { w: number; d: number; h: number; y: number; t: number; stock?: Stock; ground?: boolean },
) {
  const { w, d, h, y, t, stock = "wood", ground = true } = p;
  for (const s of sides)
    b.board("cheek." + side(s), stock, [(s * (w - t)) / 2, (h + y) / 2, 0], [t, h - y, d]);
  b.board("back.case", stock, [0, (h + y) / 2, -d / 2 + t * 0.29], [w - 2 * t, h - y, t * 0.58]);
  b.board("base.case", stock, [0, y - t / 2, 0], [w, t, d]);
  b.board("top.cap", "inset", [0, h - t / 2, 0], [w + t, t, d + t * 0.46]);
  if (ground) {
    b.board("plinth.kick", stock, [0, (y - t) / 2, 0], [w - t, y - t, d - t]);
    b.foot("plinth", [0, 0, 0]);
  }
}
/** @param b - Assembly. @param p - Bank of side-hung fronts. Rotate every
 * stile, rail, pull and panel about its own hinge. The leftmost door opens
 * outward first so the visible pull never sweeps into a neighbouring bay. */
export function front(
  b: Workshop,
  p: {
    id: string;
    w: number;
    y: number;
    h: number;
    z: number;
    t: number;
    n: number;
    angle: number;
    glazed?: boolean;
    bars?: number;
    offset?: number;
  },
) {
  const { id, w, y, h, z, t, n, angle, glazed = false, bars = 0 } = p,
    pitch = w / n;
  for (let i = 0; i < n; i++) {
    const prefix = id + "." + String(i),
      sideId = i % 2 === 0 ? 1 : -1;
    const origin = (p.offset ?? 0) - w / 2 + pitch * (sideId === 1 ? i : i + 1);
    const bay = pitch * 0.972,
      f = Math.min(t * 1.52, bay * 0.14, h * 0.13),
      knob = pitch - f * 0.74;
    // Shared jambs mount the pivot on the front of the hardware; basic
    // solid wood stays inside its own bay for the whole positive sweep.
    // Conservative knob protrusion governs the final angle below 90°.
    const hingeDepth = t / 2;
    const stop = n === 1 ? (110 * Math.PI) / 180 : Math.atan2(knob - f * 0.4, t + f * 0.43);
    const selected = i === 0 ? (angle * Math.PI) / 180 : 0;
    const a = b.interactive ? Math.min(stop, selected) : selected;
    const yaw = -a * sideId;
    const point = (x: number, Y: number, Z: number): V =>
      b.interactive
        ? [
            origin + sideId * (Math.cos(a) * x - Math.sin(a) * (Z - hingeDepth)),
            Y,
            z + hingeDepth + Math.sin(a) * x + Math.cos(a) * (Z - hingeDepth),
          ]
        : [
            origin + sideId * (Math.cos(a) * x - Math.sin(a) * Z),
            Y,
            z + Math.sin(a) * x + Math.cos(a) * Z,
          ];
    const build = () => {
      b.board(
        "door." + prefix,
        glazed ? "glass" : "inset",
        point(pitch / 2, y, 0),
        [bay - f, h - f, t * 0.62],
        [0, yaw, 0],
      );
      for (const s of sides) {
        b.board(
          "stile." + prefix + "." + side(s),
          "wood",
          point((pitch + s * (bay - f)) / 2, y, 0),
          [f, h, t],
          [0, yaw, 0],
        );
        b.board(
          "rail." + prefix + "." + side(s),
          "wood",
          point(pitch / 2, y + (s * (h - f)) / 2, 0),
          [bay - 2 * f, f, t],
          [0, yaw, 0],
        );
        b.rod(
          "hinge." + prefix + "." + side(s),
          "metal",
          point(0, y + s * h * 0.31 - t, b.interactive ? hingeDepth : 0),
          point(0, y + s * h * 0.31 + t, b.interactive ? hingeDepth : 0),
          t * 0.23,
          1,
          0,
          1,
        );
      }
      row(bars, ((h - 2 * f) * (bars - 1)) / (2 * Math.max(1, bars + 1)), (Y, k) => {
        b.board(
          "muntin." + prefix + "." + String(k),
          "wood",
          point(pitch / 2, y + Y, t * 0.24),
          [bay - 2 * f, f * 0.34, t * 0.51],
          [0, yaw, 0],
          1,
        );
      });
      b.rod(
        "knob." + prefix,
        "metal",
        point(knob, y, t * 0.38),
        point(knob, y, t * 1.45),
        f * 0.27,
        1.25,
        0.48,
        1,
      );
    };
    if (!b.interactive) build();
    else
      b.moving(
        {
          id: "open",
          label: "Door opening",
          path: ["door", id, String(i)],
          initial: a / stop,
          durationTicks: 42,
          // Barrel and hinges are stationary; only door parts follow their axis.
          fixed: sides.map((s) => "hinge." + prefix + "." + side(s)),
          motion: {
            kind: "hinge",
            pivot: [origin, y, z + hingeDepth],
            axis: [0, 1, 0],
            radians: -sideId * stop,
          },
        },
        build,
      );
  }
}
