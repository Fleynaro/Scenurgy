import { bay } from "./loft";
import type { Skin, Paint } from "./skin";
import { shutterTrackRadius, type HandShutter } from "./shutter-plan";

/** Stamp the two outward-facing skins on each fixed-width door leaf. */
export function drawShutter(m: Skin, leaf: HandShutter) {
  const { x, a, b, thickness, end } = leaf;
  const half = thickness / 2;
  m.box("carbon", [x - half, bay.floor, a], [x + half, bay.top, b]);
  if (m.level === 2) return;
  // Both faces are visible: a pilot outside and one standing on the deck see
  // the same moving leaves. Add stamped armour on both sides, inside each
  // leaf's fixed silhouette rather than letting mouldings block the aperture.
  for (const dir of [-1, 1]) {
    const plane = x + dir * (half + 0.016);
    const panel = (
      paint: Paint,
      lift: number,
      zs: [number, number, number, number],
      ys: [number, number, number, number],
    ) => {
      const px = plane + dir * lift;
      m.face(
        paint,
        [dir, 0, 0],
        [px, ys[0], zs[0]],
        [px, ys[1], zs[1]],
        [px, ys[2], zs[2]],
        [px, ys[3], zs[3]],
      );
    };
    const lo = a + 0.8,
      hi = b - 0.8;
    panel("steel", 0, [lo, lo, hi - 1.6, hi], [-4.7, 2.1, 2.1, -4.7]);
    panel("slate", 0, [lo + 1.6, lo, hi, hi], [2.65, 10.6, 10.6, 2.65]);
    if (m.level === 1) continue;
    const seam = end === 1 ? a + 0.28 : b - 0.8;
    panel("ash", 0.04, [seam, seam, seam + 0.52, seam + 0.52], [-5.65, 11.35, 11.35, -5.65]);
    for (let j = 0; j < 3; j++) {
      const k = lo + 1.55 + j * 1.38;
      panel("trench", 0.04, [k, k + 0.25, k + 0.89, k + 0.64], [7.2, 9.12, 9.12, 7.2]);
    }
    const p = hi - 3.05;
    panel("carbon", 0.04, [p, p, hi - 0.65, hi - 0.65], [-3.4, -1.7, -1.7, -3.4]);
  }
}

/** Fixed ceiling rails are entirely above the admission envelope. A narrow
 * jamb cassette extends beyond each end of the hull cut to receive the five
 * rigid overlapping leaves; it does not fill the centre of the passage. */
export function drawShutterTracks(m: Skin) {
  for (const s of [-1, 1]) {
    const box = (
      paint: Paint,
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z0: number,
      z1: number,
    ) => {
      const x = [s * x0, s * x1];
      m.box(paint, [Math.min(...x), y0, z0], [Math.max(...x), y1, z1]);
    };
    const ends = [bay.aft - 15.35, bay.fore + 15.35] as const;
    for (const [z0, z1] of [
      [ends[0], bay.aft],
      [bay.fore, ends[1]],
    ] as const) {
      box("trench", 89.8, 102.8, 10.65, 12.05, z0, z1);
      box("trench", 89.8, 102.8, -6.12, -5.75, z0, z1);
      box("carbon", 90.2, 91.05, -5.75, 10.65, z0, z1);
    }
    if (m.level === 2) continue;
    for (let i = 0; i < 5; i++) {
      const tx = shutterTrackRadius(i);
      box("steel", tx - 0.32, tx + 0.32, 10.85, 11.22, ends[0], ends[1]);
      if (m.level === 0) box("carbon", tx - 0.12, tx + 0.12, 11.22, 11.95, ends[0], ends[1]);
    }
    if (m.level === 0)
      for (let j = 0; j < 9; j++) {
        const z = bay.aft + 3 + (j * (bay.fore - bay.aft - 6)) / 8;
        box("slate", 96.2, 102.7, 11.5, 12.02, z - 0.4, z + 0.4);
      }
  }
}
