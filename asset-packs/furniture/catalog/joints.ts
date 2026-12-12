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
