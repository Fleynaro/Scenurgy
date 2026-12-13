import { centre, Jig, type PalaceKit } from "../kit/stock";
import { vaultHeight } from "../vault";

/** @param f - Centred base frame. The base, drum, neck and capital stack
 * exactly from the supporting floor to the requested abacus elevation. */
export function appendPalaceColumn(k: PalaceKit, f: Jig, id: string, h: number) {
  const c = k.c,
    r = c.pierRadius,
    b = r * 1.42,
    n = c.facets,
    cut = k.lod ? 8 : 16;
  k.box(f, id + ".socle", "plinth", "dark", -b, b, 0, 0.31, -b, b, true);
  k.box(
    f,
    id + ".square",
    "plinth",
    "edge",
    -b * 0.93,
    b * 0.93,
    0.31,
    0.44,
    -b * 0.93,
    b * 0.93,
    true,
  );
  k.turned(id + ".shaft", "column", "vein", f.p(0, 0.44, 0), h - 1.11, r, r * 0.93, n, true);
  k.turned(
    id + ".echinus",
    "capital",
    "edge",
    f.p(0, h - 0.67, 0),
    0.23,
    r * 0.94,
    r * 1.23,
    n,
    true,
  );
  k.box(f, id + ".abacus", "capital", "vein", -b, b, h - 0.44, h, -b, b, true);
  // Tall paired piers can carry satellite shafts. The parameter is
  // continuous and independent of room choice or whether a dais is present.
  if (c.engaged > 0.72 && k.lod !== 2) {
    for (const sign of [-1, 1]) {
      const x = sign * 0.91 * r,
        y = 0.44,
        z = -0.5 * r,
        t = 0.265 * r * c.engaged;
      k.turned(
        id + ".reed." + String(sign),
        "drum",
        "vein",
        f.p(x, y, z),
        h - 1.11,
        t,
        t * 0.95,
        8,
      );
      if (k.lod === 0)
        k.turned(
          id + ".cuff." + String(sign),
          "astragal",
          "edge",
          f.p(x, y, z),
          0.105,
          t * 1.14,
          t * 1.18,
          8,
        );
    }
  }
  if (k.lod !== 2) {
    for (const [p, y] of [
      ["base", 0.44],
      ["neck", h - 0.76],
      ["head", h - 0.46],
    ] as const) {
      const rr = p === "head" ? 1.25 : r > 0.45 ? 1.09 : 1.06;
      k.turned(
        id + "." + p,
        "astragal",
        "edge",
        f.p(0, y, 0),
        0.085,
        r * rr,
        r * (rr - 0.035),
        cut,
      );
    }
    k.box(
      f,
      id + ".plate",
      "capital",
      "edge",
      -b * 1.04,
      b * 1.04,
      h - 0.16,
      h - 0.08,
      -b * 1.04,
      b * 1.04,
    );
    if (k.lod === 0)
      k.box(
        f,
        id + ".rule",
        "band",
        "gold",
        -b * 1.055,
        b * 1.055,
        h - 0.093,
        h - 0.074,
        -b * 1.055,
        b * 1.055,
      );
  }
  // A fitting belongs on the actual facet, not on the ideal cylinder.
  // Distance along the mounting ray is apothem / cos(relative angle).
  const bearing = -Math.PI / 2 - f.yaw,
    turn = (2 * Math.PI) / n;
  const relative = bearing - (Math.floor(bearing / turn) + 0.5) * turn;
  const radius =
    (r * (1 - (0.07 * (2.1 - 0.44)) / (h - 1.11)) * Math.cos(turn / 2)) / Math.cos(relative);
  k.seat("sconce", id + ".sconce", id + ".shaft", f.p(0, 2.1, -radius), Math.PI + f.yaw, c.lamps);
}
/** A single row defines the Northern Hall axis; two outer rows surround a
 * council floor. Leave a full column diameter of clearance at either end. */
export function colonnade(k: PalaceKit) {
  const c = k.c;
  if (c.stairs) {
    const axis = c.portalWidth / 2 + Math.max(0.77, 1.42 * c.pierRadius + 0.13);
    for (const s of [-1, 1])
      appendPalaceColumn(
        k,
        centre.move(s * axis, c.stairRise, c.depth / 2 - c.landingDepth + 0.8),
        "upper.pier." + String(s),
        vaultHeight(c, s * axis, c.depth / 2 - c.landingDepth + 0.8) - c.stairRise,
      );
    return;
  }
  const step = c.depth / (c.columns + 1);
  if (c.lanes && step < 3 * c.pierRadius) throw RangeError("Column bases intersect");
  for (let row = 0; row < c.lanes; row++)
    for (let i = 0; i < c.columns; i++) {
      const x = c.lanes === 1 ? 0 : ((row ? 1 : -1) * c.laneOffset * c.width) / 2,
        z = -c.depth / 2 + step * (i + 1);
      appendPalaceColumn(
        k,
        new Jig([x, 0, z]),
        "row." + String(row) + ".pier." + String(i),
        vaultHeight(c, x, z),
      );
    }
}
