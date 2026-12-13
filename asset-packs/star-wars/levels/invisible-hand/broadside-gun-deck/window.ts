import { block, mapProfile, slab, type Point } from "../../../props/shared/profiles";
import type { BroadsideControls } from "./plan";
import { Panel } from "./stock";

/** Glazed port side. In this local drawing u is ship length (+Z) and v is
 * deck height (+Y). A film-set reference supplies proportions, not dimensions:
 * small foot chamfers, flared lower jambs and a much steeper upper rake. */
export function broadsideBay(c: BroadsideControls) {
  const d = new Panel("bay"),
    left = -c.width / 2,
    s = c.pitch / 2,
    h = c.height;
  const a = s * c.reveal,
    l = c.sill,
    r = h - c.lintel,
    hi = r - c.bevel * (r - l),
    run = a * c.rake;
  const wall = (points: Point[], front: number, back: number) =>
    mapProfile(slab(points, back, front), ([z, y, x]) => [left + x, y, z]);
  // The pane and the opaque infill share exactly these stations. The lower
  // two corners and spring line belong to one unbroken sheet of glazing.
  const lines = [
    [l, a * 0.9],
    [l + 0.078 * (r - l), a],
    [hi, a - run * 0.41],
    [r, a - 1.66 * run],
  ] as const;
  const boundary: Point[] = [
    ...lines.map(([y, w]): Point => [w, y]),
    ...lines
      .slice()
      .reverse()
      .map(([y, w]): Point => [-w, y]),
  ];
  d.add("glass", "window", "pane", wall(boundary, -0.091, -0.139), { solid: true });
  const box = (z: number, y: number, w: number, t: number) => block(left - 0.166, y, z, 0.34, t, w);
  d.add("sill", "sill", "iron", box(0, l / 2, 2 * s, l), { solid: true });
  d.add("lintel", "soffit", "skin", box(0, (h + r) / 2, 2 * s, h - r), { solid: true });
  d.add("lip", "lip", "silver", block(left + 0.155, l - 0.061, 0, 0.372, 0.122, 2 * a), {
    solid: true,
  });
  d.add("gasket", "gasket", "ink", block(left + 0.079, l + 0.034, 0, 0.197, 0.068, 1.82 * a), {
    last: 1,
  });
  for (const sign of [-1, 1]) {
    const id = String(sign);
    for (let i = 1; i < lines.length; i++) {
      const low = lines[i - 1],
        high = lines[i];
      if (!low || !high) throw Error("Interrupted window section");
      const [y0, u] = low,
        [y1, v] = high;
      const strip = (
        i0: number,
        i1: number,
        o0: number,
        o1: number,
        depth: number,
        start: number,
      ) =>
        wall(
          [
            [sign * i0, y0],
            [sign * o0, y0],
            [sign * o1, y1],
            [sign * i1, y1],
          ],
          depth,
          start,
        );
      const key = id + "x" + String(i);
      d.add("back" + key, "wall", "skin", strip(u, v, s, s, 0.004, -0.336), { solid: true });
      d.add("reveal" + key, "mullion", "iron", strip(u, v, u + 0.27, v + 0.27, 0.39, -0.11), {
        solid: true,
      });
      d.add("rubber" + key, "gasket", "ink", strip(u, v, u + 0.074, v + 0.074, 0.421, 0.385));
      d.add(
        "line" + key,
        "trim",
        "trim",
        strip(u + 0.175, v + 0.175, u + 0.252, v + 0.252, 0.41, 0.38),
        { last: 1 },
      );
      if (i === 2) {
        d.add(
          "ochre" + key,
          "stripe",
          "gold",
          strip(u + 0.391, v + 0.391, u + 0.587, v + 0.587, 0.019, 0.003),
          { last: 1 },
        );
        for (let j = 0; j < 4; j++) {
          const y = y0 + (0.24 + 0.147 * j) * (y1 - y0);
          d.add(
            "tab" + id + "x" + String(j),
            "signal",
            "ink",
            block(left + 0.429, y, sign * (u * 0.45 + v * 0.55 + 0.16), 0.025, 0.063, 0.125),
            { last: 0 },
          );
        }
      }
    }
    // A raked rib on either side reaches into the ceiling. Keep the back
    // web continuous and add the third dimension only on the inner return.
    const z = sign * (s - 0.211),
      sx = left + 0.21;
    const profile: Point[] = [
      [sx - 0.209, 0],
      [sx + 0.21, 0],
      [sx + 0.21, h],
      [sx - 0.209, h],
    ];
    d.add("pylon" + id, "pylon", "iron", slab(profile, z - 0.21, z + 0.21), { solid: true });
    d.add(
      "brace" + id,
      "rib",
      "iron",
      slab(
        [
          [sx + 0.21, h * 0.61],
          [sx + 1.86, h],
          [sx + 0.21, h],
        ],
        z - 0.21,
        z + 0.21,
      ),
      { solid: true },
    );
    d.add(
      "rib" + id,
      "rib",
      "silver",
      slab(
        [
          [sx + 0.21, h * 0.61],
          [sx + 0.255, h * 0.61],
          [sx + 1.905, h],
          [sx + 1.86, h],
        ],
        z - 0.12,
        z + 0.12,
      ),
      { last: 1 },
    );
    for (let j = 1; j <= 3; j++)
      d.add(
        "section" + id + "x" + String(j),
        "trim",
        "trim",
        block(left + 0.028, h * j * 0.163, sign * (s + a) * 0.5, 0.046, 0.062, s - a - 0.18),
        { last: 1 },
      );
    d.add(
      "amber" + id,
      "stripe",
      "gold",
      block(left + 0.018, h * 0.7, sign * (s + a) * 0.5, 0.036, 0.42, s - a - 0.36),
    );
  }
  const head = a - run * 1.66;
  d.add("bar", "bar", "iron", block(left + 0.201, r + 0.156, 0, 0.541, 0.312, head * 2 + 0.54), {
    solid: true,
  });
  for (let j = 0; j < c.lamps; j++) {
    const z = 1.68 * head * ((j + 0.5) / c.lamps - 0.5),
      id = String(j);
    d.add(
      "socket" + id,
      "fixture",
      "ink",
      block(left + 0.444, r + 0.175, z, 0.2, 0.247, 0.35, 0.26),
    );
    d.add(
      "lamp" + id,
      "lamp",
      j === 0 ? "scarlet" : "warm",
      block(left + 0.557, r + 0.154, z, 0.039, 0.127, 0.224, 0.27),
    );
  }
  return d;
}
