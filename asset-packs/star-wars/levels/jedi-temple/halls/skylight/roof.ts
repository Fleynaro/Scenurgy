import type { Vec3 } from "@scenurgy/contracts";
import { sides, type Piece } from "../kit/stock";

/** A true elongated glazed roof opening. Width lies along X; b is the
 * half-depth of one roof panel. Assemble each half-circle by projecting
 * chords to the straight outer ends of the panel, then close the remaining
 * two strips. No opaque plane ever backs the glass. */
export function capsuleLight(p: Piece, x: number, b: number, run: number, r: number, lip: number) {
  const glass = p.child("pane", "glazing"),
    trim = p.child("trim", "frame");
  const x0 = run - r;
  // Keeping the same 20 chords in every LOD avoids a moving pane seat.
  const n = 20;
  for (const s of sides) {
    p.box("wall", -x, x, -0.02, 0.22, s < 0 ? -b : r, s < 0 ? -r : b, "solid");
    trim.box("bronze", -x0, x0, -lip, 0.05, s < 0 ? -r : -0.1 + r, s < 0 ? -r + 0.1 : r);
    for (let i = 0; i < n; i++) {
      const start = Math.PI * (i / n - 0.5),
        end = Math.PI * ((i + 1) / n - 0.5);
      const edge = (angle: number, y: number, rad = r): Vec3 => [
        s * (x0 + rad * Math.cos(angle)),
        y,
        rad * Math.sin(angle),
      ];
      const a = edge(start, -0.02),
        q = edge(end, -0.02);
      const topA = edge(start, 0.22),
        topB = edge(end, 0.22);
      p.face("wall", a, [s * x, -0.02, a[2]], [s * x, -0.02, q[2]], q, "solid");
      p.face("wall", topA, topB, [s * x, 0.22, q[2]], [s * x, 0.22, a[2]], "solid");
      p.face("wall", a, q, topB, topA, "solid");
      glass.face("glass", [s * x0, 0.1, 0], edge(start, 0.1), edge(end, 0.1), undefined, "solid");
      trim.face("bronze", edge(start, -lip), edge(start, 0.05), edge(end, 0.05), edge(end, -lip));
      trim.face(
        "gold",
        edge(start, -lip),
        edge(end, -lip),
        edge(end, -lip, r - 0.1),
        edge(start, -lip, r - 0.1),
      );
      if (!p.w.lod)
        trim.face(
          "trim",
          edge(start, -lip, r - 0.1),
          edge(end, -lip, r - 0.1),
          edge(end, 0.05, r - 0.1),
          edge(start, 0.05, r - 0.1),
        );
    }
    if (!p.w.lod)
      p.child("seam" + String(s), "joint").box(
        "gold",
        -x,
        x,
        -0.048,
        -0.02,
        s * (b - 0.045) - 0.022,
        s * (b - 0.045) + 0.022,
      );
  }
  glass.face("glass", [-x0, 0.1, -r], [-x0, 0.1, r], [x0, 0.1, r], [x0, 0.1, -r], "solid");
}

/** Bake an inexpensive textile exposure mask from the very same capsule
 * centres as the skylights. No per-fragment loops or runtime light objects.
 * One normalised plan map shades the carpet and the steps together. This
 * is soft, static pigmentation, not a claim about real-time irradiance.
 *
 * @param width - Room width in metres.
 * @param depth - Overall axial length in metres.
 * @param first - Entry-facing edge of the bank of glazed panels.
 * @param b - Half-panel pitch along Z.
 * @param count - Number of light wells.
 * @param run - Half-length of one outer oval, including round ends.
 * @param r - End radius, also the half-width along Z.
 * @param size - Power-of-two texture edge at the resident detail.
 */
export function runnerChart(
  width: number,
  depth: number,
  first: number,
  b: number,
  count: number,
  run: number,
  r: number,
  size: number,
) {
  return (xyz: Float32Array) => {
    const rgba = new Uint8Array(size * size * 4),
      uv = new Float32Array((xyz.length / 3) * 2);
    // Babylon asks for metre-space UVs in the same order as position
    // triples. This map is sampled without an extra atlas or face split.
    for (let i = 0, j = 0; i < xyz.length; i += 3) {
      uv[j++] = 0.5 + (xyz[i] ?? 0) / width;
      uv[j++] = 0.5 + (xyz[i + 2] ?? 0) / depth;
    }
    for (let j = 0; j < size; j++) {
      const z = ((j + 0.5) / size - 0.5) * depth;
      // Distance to the nearest well is sufficient even in a long room;
      // clamp the index, not the distance, at the ends of the bank.
      const cell = Math.max(0, Math.min(count - 1, Math.floor((z - first) / (2 * b))));
      const dz = z - first - (2 * cell + 1) * b;
      for (let i = 0; i < size; i++) {
        const x = Math.abs(((i + 0.5) / size - 0.5) * width);
        // Round the ends with a capsule distance field, blur by one quarter
        // of the panel spacing and leave the alcoves in soft shadow.
        const dx = Math.max(0, x - run + r);
        const glow = Math.max(0, Math.min(1, (r + 0.5 * b - Math.hypot(dx, dz)) / b));
        const light = glow * glow * (3 - 2 * glow);
        const thread = (Math.imul(i + 37 * j, 0x5f356495) >>> 27) / 4;
        const value = 159 + thread + 84 * light;
        const k = (j * size + i) * 4;
        rgba[k] = value;
        rgba[k + 1] = value;
        rgba[k + 2] = value + 4;
        rgba[k + 3] = 255;
      }
    }
    return { rgba, uv, width: size, height: size };
  };
}
