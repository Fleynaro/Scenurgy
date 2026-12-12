import type { Paint, Pen, V } from "../mesh";

/** One corner with a shared analytic normal on all incident patches. */
type Corner = { at: V; normal: V };
/** @param detail - Number of arc segments in each quadrant.
 * @returns Counterclockwise rounded rectangle directions. Include both
 * tangencies so the long sides stay straight between adjacent arcs. */
function outline(detail: number) {
  return Array.from({ length: 4 * (detail + 1) }, (_, i) => {
    const q = Math.floor(i / (detail + 1)),
      angle = ((q + (i % (detail + 1)) / detail) * Math.PI) / 2;
    return {
      sx: q === 0 || q === 3 ? 1 : -1,
      sy: q < 2 ? 1 : -1,
      u: Math.cos(angle),
      v: Math.sin(angle),
    };
  });
}
const full = outline(3),
  regular = outline(2),
  sparse = outline(1);

/** @param m - Near-level writer. @param paint - Existing surface slot.
 * @param center - Upholstery centre. @param size - Full extents in metres.
 * @param kind - Seat element. @param arcs - Corner arc resolution.
 * @param dense - Use two sections and triangulate caps without poles.
 * Loft rounded rectangles around a slightly proud centre on each side.
 * Each corner is a quarter ellipse. The inner contour has half the corner
 * radii and the same arc centres as the rim. The face therefore rolls
 * smoothly into the side even across a long horizontal or vertical edge.
 * A maximum-density back has eight side quads and two octagonal end
 * faces with six triangles each, giving 28 triangles per closed shell. */
export function upholstery(
  m: Pen,
  paint: Paint,
  center: V,
  size: V,
  kind: "back" | "rest" | "pad",
  arcs: 1 | 2 | 3,
  dense: boolean,
) {
  const flat = kind === "pad",
    back = kind === "back";
  const [x, y, z] = center,
    w = size[0] / 2,
    h = size[flat ? 2 : 1] / 2,
    d = size[flat ? 1 : 2] / 2;
  const rx = kind === "rest" ? 0.31 : 0.23,
    ry = kind === "rest" ? 0.58 : back ? 0.16 : 0.22;
  const taper = back ? 0.15 : flat ? 0 : 0.07,
    rake = back ? -0.6 * d : flat ? 0 : -0.09 * d;
  const profile = arcs === 1 ? sparse : arcs === 2 ? regular : full;
  // X = w u (1 − taper (v + 1)/2), Y = h v, Z = d t + rake v.
  // Apply the inverse transpose of this taper and shear to the padded
  // surface normal. The horizontal cushion exchanges height and depth.
  const corner = (u: number, v: number, t: number, nx: number, ny: number, nz: number): Corner => {
    const scale = 1 - (taper * (v + 1)) / 2;
    const a = nx / scale,
      b = ny + ((a * w * u * taper) / 2 - nz * rake) / h;
    const X = x + w * u * scale,
      Y = h * v,
      Z = d * t + rake * v;
    return flat
      ? { at: [X, y + Z, z + Y], normal: [a, nz, b] }
      : { at: [X, y + Y, z + Z], normal: [a, b, nz] };
  };
  const patch = (a: Corner, b: Corner, c: Corner, e?: Corner) => {
    m.face(paint, a.normal, a.at, b.at, c.at, e?.at, (p) =>
      p === a.at
        ? a.normal
        : p === b.at
          ? b.normal
          : p === c.at
            ? c.normal
            : (e?.normal ?? c.normal),
    );
  };
  let prev: Corner[] | undefined;
  for (const t of dense
    ? [-0.85, 0.85]
    : arcs < 3
      ? [-0.91, 0, 0.91]
      : [-0.91, -0.48, 0.48, 0.91]) {
    const cheek = Math.abs(t) > 0.8,
      r = dense ? 1 : cheek ? 0.5 : 1;
    // The radial components follow the ellipse gradient. A small outward
    // bias on the face models the crown of a lightly filled fabric cover.
    const ring = profile.map(({ sx, sy, u, v }) =>
      corner(
        sx * (1 - rx) + r * rx * u,
        sy * (1 - ry) + r * ry * v,
        t,
        (u * d) / (w * rx),
        (v * d) / (h * ry),
        cheek ? Math.sign(t) * (dense ? 1.65 : 4) : 0,
      ),
    );
    const pole = corner(0, 0, Math.sign(t), 0, 0, Math.sign(t));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const a = ring[i],
        b = ring[j];
      if (!a || !b) throw Error("Missing upholstery arc");
      if (dense) {
        const anchor = ring[0];
        if (anchor && i > 0 && j !== 0) patch(anchor, a, b);
      } else if (cheek) patch(pole, a, b);
      if (prev) {
        const c = prev[i],
          e = prev[j];
        if (!c || !e) throw Error("Mismatched upholstery rings");
        patch(c, e, b, a);
      }
    }
    prev = ring;
  }
}

/** @param m - Near-level writer. @param paint - Existing base finish.
 * @param center - Plinth centre. @param size - Rectangular footprint.
 * Two aft supports and a front toe form a stable triangular pedestal
 * inside the same footprint. Both caps remain closed at eight triangles. */
export function pedestal(m: Pen, paint: Paint, center: V, size: V) {
  const [x, y, z] = center;
  const end = (sign: number): [V, V, V] => {
    const level = y + (sign * size[1]) / 2;
    return [
      [x - size[0] / 2, level, z - size[2] / 2],
      [x + size[0] / 2, level, z - size[2] / 2],
      [x, level, z + size[2] / 2],
    ];
  };
  const [a, b, c] = end(-1),
    [d, e, f] = end(1);
  m.face(paint, [0, -1, 0], a, b, c);
  m.face(paint, [0, 1, 0], d, e, f);
  m.face(paint, [0, 0, -1], a, b, e, d);
  m.face(paint, [1, 0, 0], b, c, f, e);
  m.face(paint, [-1, 0, 0], c, a, d, f);
}
