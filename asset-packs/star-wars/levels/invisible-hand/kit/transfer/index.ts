import type { DeckPlan } from "../layout";
import { type DeckStock, rect } from "../stock";

/** The opening interval and tread run come from the same cut. Top of the
 * last tread is exactly the upper plane; the first riser sits on Y=0. */
export function stairBounds(p: DeckPlan, side: -1 | 1) {
  const x = p.dx * side,
    a = x - p.c.stairWidth / 2,
    b = x + p.c.stairWidth / 2;
  return { a, b, x, loop: rect(a, b, p.front, p.front + p.run) };
}
function guard(k: DeckStock, id: string, x0: number, x1: number, y: number, z: number) {
  const { guardHeight: h, guardPitch } = k.p.c,
    posts = Math.max(1, Math.ceil((x1 - x0) / guardPitch));
  const q = y + h;
  k.block(
    id + ".cap",
    "handrail",
    "rail",
    x0,
    x1,
    q - 0.046,
    q + 0.022,
    z - 0.05,
    z + 0.05,
    "both",
  );
  k.block(
    id + ".mid",
    "handrail",
    "frame",
    x0,
    x1,
    q - 0.222,
    q - 0.18,
    z - 0.024,
    z + 0.024,
    "both",
  );
  for (let i = 0; i <= posts; i++) {
    const x = x0 + 0.054 + ((x1 - x0 - 0.108) * i) / posts,
      label = id + ".post." + String(i);
    k.block(
      label,
      "upright",
      "inset",
      x - 0.024,
      x + 0.024,
      y,
      q - 0.046,
      z - 0.024,
      z + 0.024,
      "both",
    );
    if (!k.lod) {
      k.block(
        label + ".shoe",
        "join",
        "frame",
        x - 0.055,
        x + 0.055,
        y,
        y + 0.08,
        z - 0.074,
        z + 0.074,
      );
      k.block(
        label + ".guide",
        "light",
        "marker",
        x - 0.024,
        x + 0.024,
        q - 0.145,
        q - 0.097,
        z + 0.024,
        z + 0.036,
      );
    }
  }
}
/** Two optional free edges are guarded only between landing openings.
 * The three walkable gaps share no geometry with a balustrade. */
export function appendTransfer(k: DeckStock) {
  const { c, layout: l, front: f, run } = k.p,
    h = l.upperHeight,
    w = l.halfWidth;
  const left = stairBounds(k.p, -1),
    right = stairBounds(k.p, 1);
  const count = k.lod === 2 ? 2 : Math.ceil((2 * w) / c.deckPitch);
  const edge = (i: number) => -w + (2 * w * i) / count;
  k.tile("upper", "terrace", "plate", -w, w, l.aft, f, h, "solid");
  for (let i = 0; i < count; i++) {
    const x = edge(i),
      end = edge(i + 1),
      dx = k.lod === 2 ? 0 : c.deckSeam;
    const label = "upper.plate." + String(i);
    k.tile(label, "plate", i % 3 === 0 ? "brushed" : "plate", x + dx, end, l.aft, f, h);
    if (dx) k.tile("upper", "terrace", "seam", x, x + dx, l.aft, f, h);
  }
  k.support("threshold", [l.portalX ?? 0, h, l.aft], 17000);
  k.support("upper", [0, h, (l.aft + f) / 2], 17000);
  // Roll-up fascia is interrupted by each flight. No vertical sheet in
  // the middle of a passage: even the collision uses these same gaps.
  for (const [i, [a, b]] of (
    [
      [-w, left.a],
      [left.b, right.a],
      [right.b, w],
    ] as const
  ).entries()) {
    const name = "guard." + String(i);
    k.skin(name, "riser", "frame", [0, 0, 1], [a, 0, f], [b, 0, f], [b, h, f], [a, h, f], "both");
    k.block(name + ".lip", "border", "inset", a, b, h - 0.22, h - 0.012, f, f + 0.085);
    const n = Math.ceil((b - a) / 2.4);
    for (let j = 0; j < n; j++) {
      const u = a + ((b - a) * j) / n,
        v = a + ((b - a) * (j + 1)) / n;
      k.block(
        name + ".lamp." + String(j),
        "ribbon",
        "white",
        u + 0.1,
        v - 0.1,
        h - 0.178,
        h - 0.061,
        f + 0.085,
        f + 0.099,
      );
      if (k.lod === 0) {
        k.block(
          name + ".panel." + String(j),
          "plate",
          "inset",
          u + 0.085,
          v - 0.085,
          0.12,
          h - 0.34,
          f,
          f + 0.036,
        );
        k.block(
          name + ".shoe." + String(j),
          "join",
          "frame",
          u + 0.12,
          v - 0.12,
          0.02,
          0.13,
          f,
          f + 0.067,
        );
      }
    }
    guard(k, name, a + 0.065, b - 0.065, h, f - 0.117);
  }
  for (const side of [-1, 1] as const) {
    const { a, b, x } = stairBounds(k.p, side),
      name = side < 0 ? "flight.left" : "flight.right";
    // A dark backing catches light through the open plate gaps. It is
    // an optical liner, not a second walkable surface inside a stair.
    k.tile(name + ".under", "backplate", "seam", a, b, f, f + run, 0);
    k.skin(
      name + ".rear",
      "backplate",
      "frame",
      [0, 0, 1],
      [a, 0, f],
      [b, 0, f],
      [b, h, f],
      [a, h, f],
    );
    const { stairCount: n, stairSkirt } = c,
      dh = h / n,
      dz = run / n;
    k.end(name + ".top", [x, h, f], Math.PI);
    k.end(name + ".bottom", [x, 0, f + run], 0);
    for (let i = 0; i < n; i++) {
      const j = i + 1,
        lo = i * dh,
        y = j === n ? h : j * dh,
        z = f + run - j * dz,
        tip = f + run - i * dz;
      const id = name + ".step." + String(i);
      k.datum(id, "tread", [x, y, (z + tip) / 2]);
      k.support(id, [x, y, (z + tip) / 2], 2300);
      // Visible floating plate, but a solid step riser for a capsule controller.
      // A physical riser never extends above the matching visible tread.
      k.tile(id, "tread", "plate", a, b, z, tip, y, "solid");
      k.skin(
        id,
        "riser",
        "frame",
        [0, 0, 1],
        [a, lo, tip],
        [b, lo, tip],
        [b, y, tip],
        [a, y, tip],
        "solid",
      );
      k.block(id, "tread", i % 3 ? "plate" : "brushed", a, b, y - dh * stairSkirt, y, z, tip);
      const stripe = side < 0 ? b - 0.622 : a + 0.622;
      k.block(
        id + ".light",
        "light",
        "white",
        stripe - 0.39,
        stripe + 0.39,
        y - dh * stairSkirt * 0.7,
        y - dh * stairSkirt * 0.27,
        tip,
        tip + 0.006,
      );
      if (k.lod < 2) {
        k.tile(
          id + ".nosing",
          "insert",
          "frame",
          a + 0.043,
          b - 0.043,
          tip - dz * 0.25,
          tip - dz * 0.125,
          y + 0.002,
        );
        if (!k.lod)
          for (const end of [-1, 1]) {
            const centre = end < 0 ? a + 0.12 : b - 0.12;
            k.tile(
              id + (end < 0 ? ".L" : ".R"),
              "splice",
              "inset",
              centre - 0.037,
              centre + 0.037,
              z + 0.018,
              tip - 0.018,
              y + 0.002,
            );
          }
      }
      for (const s of [-1, 1]) {
        const q = x + s * c.stairWidth * 0.34;
        k.block(
          name + (s < 0 ? ".L" : ".R"),
          "stringer",
          "frame",
          q - 0.065,
          q + 0.065,
          Math.max(0, lo - dh * 0.92),
          y - dh * stairSkirt,
          z,
          tip,
        );
      }
    }
  }
}
