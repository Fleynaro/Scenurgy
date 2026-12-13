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

/** Continuous textile pigment across the carpet and stair runner. The
 * only variation is yarn, never the projected position of a roof opening.
 * @param width - Room width in metres.
 * @param depth - Overall axial length in metres.
 * @param size - Power-of-two texture edge at the resident detail.
 * @returns An intrinsic albedo chart with the same UVs as the floor.
 */
export function runnerChart(width: number, depth: number, size: number) {
  return (xyz: Float32Array) => {
    const rgba = new Uint8Array(size * size * 4),
      uv = new Float32Array((xyz.length / 3) * 2);
    // Babylon asks for metre-space UVs in the same order as position
    // triples. This map is sampled without an extra atlas or face split.
    for (let i = 0, j = 0; i < xyz.length; i += 3) {
      uv[j++] = 0.5 + (xyz[i] ?? 0) / width;
      uv[j++] = 0.5 + (xyz[i + 2] ?? 0) / depth;
    }
    // Five hash bits vary the thread pigment by at most eight sRGB
    // counts. Keep it neutral so the selected dye determines the hue.
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const thread = (Math.imul(i + 37 * j, 0x5f356495) >>> 27) / 4;
        const value = 247 + thread;
        const k = (j * size + i) * 4;
        rgba[k] = rgba[k + 1] = rgba[k + 2] = value;
        rgba[k + 3] = 255;
      }
    }
    return { rgba, uv, width: size, height: size };
  };
}
