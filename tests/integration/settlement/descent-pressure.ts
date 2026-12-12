import type { SiteGeometry } from "@scenurgy/settlement-pack";

// Frozen first-failure stations from the pre-protection field. Coordinates
// and the low measurement are in metres, not references to triangles which
// might have moved. They belong only to the tests, never to a constructor.
const dips = [
  [4050, 95485182, 16, -5.625, -13.5, -6.190625000000001, -6.214922930743243],
  [4050, 95485182, 16, -5.625, -13.837, -6.190625000000001, -6.214922930743243],
  [4050, 95485182, 32, 0, -11.625, -5.178125, -5.1865234375],
  [4050, 95485182, 32, -0.337, -11.625, -5.178125, -5.1865234375],
  [4900, 95485182, 8, -8.663, -8.625, -7.856944444444443, -7.909398297079249],
  [4900, 95485182, 8, -8.663, -8.25, -7.924999999999999, -7.968017578124999],
  [4900, 95485182, 32, -9, -7.875, -7.9930555555555545, -8.00146484375],
  [4900, 95485182, 32, -8.663, -7.875, -7.9930555555555545, -8.03076171875],
  [4900, 1015996319, 16, -6.75, -16.163, -6.563888888888888, -6.579345050987182],
  [4900, 1015996319, 16, -7.125, -16.163, -6.631944444444444, -6.68530933277027],
  [4900, 1015996319, 32, 0, -14.625, -5.543055555555555, -5.575927734375],
  [4900, 1015996319, 32, -0.337, -14.625, -5.543055555555555, -5.575927734375],
  [4900, 3400957021, 16, -6.75, -16.5, -6.563888888888888, -6.574675372116584],
  [4900, 3400957021, 16, -7.125, -16.5, -6.631944444444444, -6.661276424632353],
  [4900, 3400957021, 16, -7.125, -16.837, -6.631944444444444, -6.647494046326849],
  [4900, 3400957021, 32, 0, -14.625, -5.543055555555555, -5.575927734375],
  [4900, 3400957021, 32, 0.337, -14.625, -5.543055555555555, -5.575927734375],
] as const;

/** @param g - Emitted dry geometry. @param fall - Millimetres of separation.
 * @param seed - Survey seed. @param detail - Actual representation.
 * @returns Number of validated historical deviations. Recover height by a
 * vertical ray against the final wearing material. Never call the producer's
 * support index or its projection helper, and never count a nominal grade. */
export function preservedRamps(g: SiteGeometry, fall: number, seed: number, detail: number) {
  let count = 0;
  for (const [drop, world, level, x, z, y, previous] of dips) {
    if (drop !== fall || seed !== world || level !== detail) continue;
    let best = -Infinity;
    for (const batch of g.batches) {
      if (batch.material !== "earth") continue;
      const p = batch.positions,
        t = batch.indices;
      for (let i = 0; i < t.length; i += 3) {
        const a = 3 * Number(t[i]),
          b = 3 * Number(t[i + 1]),
          c = 3 * Number(t[i + 2]);
        const x0 = Number(p[a]),
          h0 = Number(p[a + 1]),
          z0 = Number(p[a + 2]);
        const dx = Number(p[b]) - x0,
          dz = Number(p[b + 2]) - z0;
        const ex = Number(p[c]) - x0,
          ez = Number(p[c + 2]) - z0;
        const det = dx * ez - dz * ex;
        if (det >= -1e-10) continue;
        const u = ((x - x0) * ez - (z - z0) * ex) / det,
          v = (dx * (z - z0) - dz * (x - x0)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
        const h = h0 + u * (Number(p[b + 1]) - h0) + v * (Number(p[c + 1]) - h0);
        if (h < y + 0.08) best = Math.max(best, h);
      }
    }
    if (y - previous <= 0.008 || Math.abs(best - y) > 0.003)
      throw Error("Formerly undercut support: " + [x, z, y, best].join("/"));
    count++;
  }
  return count;
}
