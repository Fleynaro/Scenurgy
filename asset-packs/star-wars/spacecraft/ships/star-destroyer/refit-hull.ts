import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { inset, plate } from "./fascia";
import type { Skin } from "./fascia";
import { beam, nose, skin, stern } from "./layout";
import type { ImperialMesh } from "./mesh";
import type { Paint } from "./materials";

/**
 * Relief over the existing four pitched hull surfaces. Literal flange
 * breaks and bows are more legible in a low view than a microscopic grid
 * texture, and stay coherent with the warm lens banks under the flange.
 * @param m - Requested level and semantic writer.
 * @param side - X reflection: -1 port, +1 starboard.
 * @param face - Y reflection: -1 belly, +1 deck.
 * @param seed - Stable appearance key for optional reinforcing stock.
 */
export function strakes(m: ImperialMesh, side: number, face: number, seed: number): void {
  m.use(
    face > 0
      ? side < 0
        ? "portPlates"
        : "starboardPlates"
      : side < 0
        ? "portBelly"
        : "starboardBelly",
  );
  const normal: Vec3 = [0, face, 0];
  /** @param x - Unsigned radius. @param z - Absolute axial location.
   * @returns A contact point on the pitched, unscaled hull quadrant. */
  const p = (x: number, z: number): Vec3 => [side * x, face * skin(x, z), z];
  // Broad, stepped sections line the two recesses, with an uninterrupted
  // service strip from the bulb to the bay. The first 80 m are clear over
  // the main doors and the first 32 m over the little forward opening.
  const pads: Skin[] =
    face > 0
      ? [
          [p(3, 54), p(44, 54), p(11, 623), p(2, 623)],
          [p(71, 12), p(103, 12), p(33, 370), p(27, 370)],
          [p(245, -578), p(274, -578), p(210, -140), p(199, -140)],
        ]
      : [
          [p(2, -302), p(49, -302), p(73, -49), p(2, -49)],
          [p(80, -50), p(102, -50), p(88, 237), p(80, 237)],
          [p(1, 237), p(78, 237), p(38, 303), p(1, 303)],
          [p(33, 304), p(68, 304), p(45, 427), p(33, 427)],
          [p(1, 428), p(43, 428), p(8, 705), p(1, 705)],
          [p(147, -476), p(188, -476), p(143, -186), p(132, -186)],
        ];
  // Wrap three long stretches of the actual rail. Their ends interrupt
  // the edge silhouette twice without widening the surveyed hull beam.
  for (const [a, b, width] of [
    [-615, -209, 43],
    [-191, 194, 34],
    [279, 568, 20],
  ] as const) {
    pads.push([p(beam(a) - width, a), p(beam(a), a), p(beam(b), b), p(beam(b) - width * 0.74, b)]);
  }
  for (const [i, pad] of pads.entries()) {
    const edge = i >= pads.length - 3;
    const outer = plate(m, edge ? "plate" : "ash", normal, pad, edge ? 3.8 : 2.8, "slate");
    if (m.level === 2) continue;
    const top = plate(m, "pearl", normal, inset(outer, 0.05, 0.01, 0.93, 0.98), 1.3, "steel");
    const count = m.level === 0 ? 7 : 4;
    // Keep some of the housing visible along each edge. The rib locations
    // are independent of individual density decisions on the next strake.
    for (let j = 0; j < count; j++) {
      const id = 8200000 + (side < 0 ? 4096 : 0) + (face < 0 ? 2048 : 0) + i * 128 + j * 8;
      if (100 * sample(seed, id) > m.params.panelDensity) continue;
      const v = (j + 0.11) / count;
      const cap = inset(
        top,
        0.07 + 0.3 * sample(seed, id + 2),
        v,
        0.72 + 0.2 * sample(seed, id + 3),
        v + (0.21 + 0.58 * sample(seed, id + 4)) / count,
      );
      const shelf = plate(
        m,
        sample(seed, id + 1) < 0.4 ? "slate" : "ash",
        normal,
        cap,
        0.42,
        m.level === 0 && j % 3 === 0 ? "steel" : undefined,
      );
      if (m.level === 0) {
        plate(m, "plate", normal, inset(shelf, 0.17, 0.09, 0.94, 0.78), 0.29);
        if (j % 2 === 0) plate(m, "steel", normal, inset(shelf, 0.23, 0.13, 0.33, 0.65), 0.58);
      }
    }
  }
}

/**
 * Build the trench as a continuous run of different-length horizontal
 * galleries. The physical wall and flange returns come from the original
 * swept hull. Runs terminate at the 728 m taper so an interpolated span
 * never leaks past the closing tip, including at half scale.
 * @param m - Active hull writer; each stock family has its own owner.
 * @param side - Sign of transverse coordinate.
 * @param seed - Recipe-local deterministic variation.
 * @param point - Existing belt map (absolute Z, height, depth inward) in metres.
 */
export function railWorks(
  m: ImperialMesh,
  side: number,
  seed: number,
  point: (z: number, y: number, depth: number) => Vec3,
): void {
  const out: Vec3 = [side, 0, 0];
  const ribs = side < 0 ? "portRibs" : "starboardRibs";
  const windows = side < 0 ? "portWindows" : "starboardWindows";
  const rail = side < 0 ? "portRail" : "starboardRail";
  /** @param a - Aft edge. @param b - Forward edge.
   * @param lo - Bottom. @param hi - Top. @param depth - Inward offset.
   * @returns One ruled wall on a single straight interval. */
  const patch = (a: number, b: number, lo: number, hi: number, depth: number): Skin => [
    point(a, lo, depth),
    point(b, lo, depth),
    point(b, hi, depth),
    point(a, hi, depth),
  ];
  // Anchor three broad lit hatches in asymmetric groups across the flank;
  // all intervening space belongs to segmented service galleries. A shared
  // station table keeps the three principal lights stable through all LODs.
  const stops = [stern, -590, -560, -152, -125, 354, 379, 728, nose];
  for (const [i, a] of stops.entries()) {
    const b = stops[i + 1];
    if (b === undefined) break;
    if (i % 2 !== 0 && b !== nose) {
      m.use(ribs);
      const casing = plate(m, "ash", out, patch(a, b, -9.7, 9.7, 10), 7, "steel");
      const opening = plate(m, "steel", out, inset(casing, 0.07, 0.04, 0.93, 0.96), 0.41);
      const strips = m.level === 0 ? 5 : m.level === 1 ? 3 : 1;
      for (let j = 0; j < strips; j++) {
        const u = (j + 0.12) / strips;
        m.use(windows);
        plate(
          m,
          "window",
          out,
          inset(
            opening,
            u,
            j % 2 === 0 ? 0.31 : 0.19,
            u + 0.67 / strips,
            j % 2 === 0 ? 0.69 : 0.82,
          ),
          0.19,
        );
      }
      continue;
    }
    // Bounded number of coffer stations per strip. The foreshortened
    // final segment gets flat relief only: the reference-depth multiplier
    // falls to 0.2 there, leaving just 2 m of clear trench.
    const count = Math.ceil((b - a) / (m.level === 0 ? 38 : m.level === 1 ? 60 : 129));
    const step = (b - a) / count;
    for (let j = 0; j < count; j++) {
      const key = 9000000 + (side < 0 ? 65536 : 0) + i * 4096 + j * 128;
      /** @param n - Independent local channel. @returns Uniform unit sample. */
      const r = (n: number) => sample(seed, key + n);
      // Share each displaced seam exactly between its two neighbours.
      // Four tenths of a pitch remains even at the two extremes.
      const station = (k: number) =>
        k === 0 || k === count
          ? a + k * step
          : a + (k + 0.6 * (sample(seed, key + (k - j) * 128 + 107) - 0.5)) * step;
      const z = station(j);
      const end = station(j + 1);
      const wall = patch(z, end, -10, 10, 10);
      m.use(ribs);
      if (m.level !== 2 && b !== nose && j % 3 === 0) {
        // A knee only every few bays breaks the original picket-fence
        // rhythm while keeping a visible load path between both flanges.
        const s = plate(m, "ash", out, inset(wall, 0.003, 0.01, 0.096, 0.99), 8.2, "steel");
        plate(m, "pearl", out, inset(s, 0.07, 0.15, 0.75, 0.85), 0.43);
      }
      for (let row = 0; row < 3; row++) {
        const q = row * 22;
        const lamp = row === Math.floor(r(99) * 3) && j % 3 !== 1;
        if (m.level === 2 && !lamp) continue;
        const start = (j % 3 === 0 ? 0.105 : 0.016) + r(q) * 0.17;
        const reach = 0.98 - r(q + 1) * 0.19;
        // Break continuous vertical seams with asymmetric sill heights.
        const cut = (k: number) => (k === 0 || k === 3 ? k : k + 0.67 * (r(101 + k) - 0.5));
        const bay = inset(wall, start, (cut(row) + 0.04) / 3, reach, (cut(row + 1) - 0.04) / 3);
        const tint = r(q + 2);
        const paint: Paint = lamp ? "steel" : tint < 0.32 ? "ash" : tint < 0.55 ? "plate" : "slate";
        m.use(ribs);
        const close = m.level === 0 && b !== nose;
        const casing = plate(
          m,
          paint,
          out,
          bay,
          b === nose ? 0.52 : 2.6 + tint * 5,
          close ? "steel" : undefined,
        );
        if (lamp) {
          const glass = plate(m, "slate", out, inset(casing, 0.08, 0.2, 0.92, 0.68), 0.16);
          m.use(windows);
          const panes = close ? 7 : 3;
          for (let p = 0; p < panes; p++) {
            if (p !== 0 && r(q + 3 + p) < 0.36) continue;
            plate(
              m,
              p === 0 && j % 4 === 0 ? "red" : "window",
              out,
              inset(glass, (p + 0.11) / panes, 0.26, (p + 0.73) / panes, 0.65),
              0.12,
            );
          }
        } else if (close && r(q + 10) < 0.38) {
          // Clipped service chase across the rack, like the paired pipes
          // visible in a grazing view of the rim. Raise only the near face.
          const chase = plate(m, "steel", out, inset(casing, 0.03, 0.15, 0.97, 0.86), 0.45);
          for (const v of [0.27, 0.68])
            plate(m, "ash", out, inset(chase, 0.1, v, 0.91, v + 0.12), 0.31);
        } else if (close) {
          const rim = plate(
            m,
            tint > 0.5 ? "ash" : "steel",
            out,
            inset(casing, 0.1, 0.17, 0.95, 0.86),
            0.26,
          );
          plate(m, "pearl", out, inset(rim, 0.05, 0.52, 0.9, 0.74), 0.31);
          for (let k = 0; k < 2; k++) {
            const u = 0.12 + 0.53 * r(q + 11) + k * 0.075;
            plate(m, "steel", out, inset(rim, u, 0.06, u + 0.034, 0.94), 0.54);
          }
        }
      }
      if (m.level === 2) continue;
      m.use(rail);
      for (const sign of [-1, 1]) {
        // 13.5 m remains inside the narrowest tip's 13.975 m half-depth.
        const lip = patch(z + 0.3, end - 0.4, sign * 10.3, sign * 13.5, 0);
        plate(m, j % 3 === 0 ? "steel" : "slate", out, inset(lip, 0.06, 0.06, 0.98, 0.3), 0.25);
        if (m.level === 0) plate(m, "plate", out, inset(lip, 0.23, 0.43, 0.71, 0.91), 0.37);
      }
    }
  }
}
