import type { SiteSample, Cell } from "@scenurgy/settlement-pack";
/** The broad water survey admits a crossing of the frame only at the
 * two requested mouths, not a particular exterior course or bank. The
 * second outlet is an independent dry approach through the same face.
 * @param rotated - Transpose the entire survey including the dry arm.
 * @param x - Transverse stream station. @param road - Dry station.
 * @param pitch - Physical survey pitch, in metres.
 * @returns Input to the ordinary public survey. */
export function watershed(rotated: boolean, x: number, road: number, pitch: number) {
  const n = 31,
    at = (u: number, v: number): Cell => (rotated ? [v, u] : [u, v]),
    samples: SiteSample[] = [];
  for (let i = 0; i < n; i++)
    for (const j of [0, n - 1]) {
      samples.push({ at: at(i, j), layer: "water", value: 0 });
      if (i > 0 && i !== n - 1 && i !== x) samples.push({ at: at(j, i), layer: "water", value: 0 });
    }
  for (let d = 0; d <= 3; d++) samples.push({ at: at(d, road), layer: "road", value: 1 });
  return {
    size: n,
    cellSize: pitch,
    relief: 36.8,
    rivers: 1,
    lakes: 0,
    vegetation: 0.23,
    style: { period: 0.62, hue: 97, richness: 0.42 },
    items: [],
    links: [],
    samples,
  };
}
