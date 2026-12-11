import { beam, turned } from "./solids";
import { mix, noise, type Stock, type Swatch, type SitePoint } from "./stream";

/** Wind-shaped crowns are attached to actual branching trunks. The outer span of an
 * explicit tree is capped by its reserved patch. Shared foliage batches contain many trees.
 * @param s - Placed frame. @param h - Total height. @param radius - Maximum crown radius.
 * @param seed - Stable tree identity. @param pine - Needle whorls or a broad deciduous crown. */
export function tree(s: Stock, h: number, radius: number, seed: number, pine: boolean): void {
  const base = mix(0x5d4533, 0x937a52, noise(seed, 3, 3) * 0.55),
    r = radius * 0.89;
  const tone = noise(seed, 0, 19);
  const greens = pine
    ? mix(0x295746, 0x4e7757, tone)
    : tone > 0.8
      ? mix(0xb3a35d, 0xc3a263, (tone - 0.8) * 4)
      : mix(0x547647, 0x99a95f, tone);
  turned(
    s,
    "trunk",
    "wood",
    base,
    [0, 0, 0],
    [
      { y: 0, x: r * 0.19, z: r * 0.21 },
      { y: h * 0.1, x: r * 0.115, z: r * 0.12 },
      { y: h * 0.68, x: r * 0.055, z: r * 0.06, dx: r * 0.045 },
    ],
    s.fine ? 6 : 5,
  );
  if (pine) {
    const n = s.fine ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        y = h * (0.2 + t * 0.66),
        w = r * (1 - t * 0.75),
        top = h * (i === n - 1 ? 1 : 0.65 + t * 0.34);
      turned(
        s,
        "needles",
        "leaf",
        mix(greens, 0x93a575, t * 0.41),
        [r * 0.05 * t, y, 0],
        [
          { y: 0, x: w * 0.85, z: w * 0.85, skirt: h * 0.069 },
          { y: h * 0.045, x: w, z: w, angle: i * 0.28, skirt: h * 0.035 },
          { y: (top - y) * 0.42, x: w * 0.65, z: w * 0.65, angle: i * 0.28 + 0.1 },
          { y: top - y, x: w * 0.027, z: w * 0.027 },
        ],
        s.fine ? 7 : 5,
        seed + i,
        0.25,
      );
    }
  } else {
    const crown = (x: number, y: number, z: number, w: number, top: number, k: number) => {
      turned(
        s,
        "foliage",
        "leaf",
        mix(greens, 0xd0ca77, noise(seed, k, 9) * 0.23),
        [x, y, z],
        [
          { y: 0, x: w * 0.38, z: w * 0.37 },
          { y: top * 0.22, x: w * 0.9, z: w * 0.85 },
          { y: top * 0.58, x: w, z: w * 0.92, angle: 0.28 },
          { y: top * 0.83, x: w * 0.68, z: w * 0.65, angle: 0.43 },
          { y: top, x: w * 0.16, z: w * 0.19 },
        ],
        s.fine ? 7 : 5,
        seed + k,
        0.32,
      );
    };
    const sides = s.fine ? 3 : 2;
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides + tone * 4,
        x = Math.cos(a) * r * 0.44,
        z = Math.sin(a) * r * 0.44,
        y = (0.31 + 0.1 * noise(seed, i, 11)) * h;
      beam(s, "branch", "wood", base, [0, h * 0.24, 0], [x, h * 0.6, z], r * 0.104);
      crown(x, y, z, r * 0.57, h * 0.41, i);
    }
    crown(r * 0.045, h * 0.52, 0, r * 0.76, h * 0.48, 7);
  }
}
/** Outcrop of tilted natural facets. @param s - Frame. @param width - Maximum X.
 * @param height - Exposed height. @param depth - Maximum Z. @param seed - Shape variation. @param color - Stone lithology. */
export function rock(
  s: Stock,
  width: number,
  height: number,
  depth: number,
  seed: number,
  color: Swatch,
): void {
  const w = width * 0.431,
    d = depth * 0.431;
  turned(
    s,
    "outcrop",
    "stone",
    color,
    [0, 0, 0],
    [
      { y: 0, x: w * 0.7, z: d * 0.72 },
      { y: height * 0.23, x: w, z: d },
      { y: height * 0.7, x: w * 0.79, z: d * 0.73, dx: w * 0.08, angle: 0.13 },
      { y: height, x: w * 0.32, z: d * 0.27, dx: -w * 0.11, angle: 0.23 },
    ],
    s.fine ? 7 : 5,
    seed,
    0.27,
  );
}
/** Build a continuous rough annular arch with a clear +Z opening and an interior rock wall.
 * @param s - Placed local frame. @param w - Reservation. @param d - Reservation. @param seed - Rock joint variation. */
export function cave(s: Stock, w: number, d: number, seed: number): void {
  const width = w * 0.46,
    depth = d * 0.43,
    h = Math.min(w * 0.47, d * 0.67),
    steps = s.fine ? 12 : 8;
  const ring = (i: number, outer: boolean, front: boolean): SitePoint => {
    const a = (i / steps) * Math.PI,
      r = outer ? 1 : 0.52,
      damage = outer ? 0.93 + noise(seed, i, front ? 0 : 1) * 0.07 : 1;
    return [
      Math.cos(a) * width * r * damage,
      Math.sin(a) * h * r * damage,
      front ? depth * (0.8 + 0.14 * noise(seed, i, 9)) : -depth * (outer ? 0.92 : 0.71),
    ];
  };
  for (let i = 0; i < steps; i++) {
    const a = ring(i, true, true),
      b = ring(i + 1, true, true),
      c = ring(i, false, true),
      e = ring(i + 1, false, true),
      A = ring(i, true, false),
      B = ring(i + 1, true, false),
      C = ring(i, false, false),
      E = ring(i + 1, false, false);
    const tint = mix(0x727b76, 0xa7aa8e, noise(seed, i, 6) * 0.77);
    s.face("face", "stone", tint, a, b, e, c);
    s.face("vault", "stone", tint, a, A, B, b);
    s.face("inner-vault", "stone", 0x626961, c, e, E, C);
    s.face("back", "stone", tint, A, C, E, B);
  }
  const heel: SitePoint = [0, h * 0.35, -depth * 1.035];
  for (let i = 0; i < steps; i++)
    s.face(
      "rear-outcrop",
      "stone",
      mix(0x777e74, 0x969d85, noise(seed, i, 18) * 0.48),
      ring(i + 1, true, false),
      ring(i, true, false),
      heel,
    );
  s.face("rear-outcrop", "stone", 0x777b71, ring(0, true, false), ring(steps, true, false), heel);
  const far: SitePoint[] = [];
  for (let i = 0; i <= steps; i++) far.push(ring(i, false, false));
  s.face("chamber", "stone", 0x4c544e, ...far);
}
