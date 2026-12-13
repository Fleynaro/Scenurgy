import type { SiteOpenSlab } from "@scenurgy/settlement-pack/fit-out";
import { sitePedestrian, type SiteGeometry } from "@scenurgy/settlement-pack";
import { cut, point, radius, tolerance } from "./readback";

/** @param i - Ordered from rear to road. @param n - Number of cross walls.
 * @returns The centred bay retains the normal room furniture slot. */
export function bayId(i: number, n: number) {
  return i === n / 2 ? "core" : "bay" + String(i);
}

/** @param h - Host interface, not the constructor's fitted cells.
 * @param mesh - Combined indexed geometry at one actual level.
 * @returns Whether the directed route from the outside boundary reaches
 * the innermost chamber through every shared threshold. The aperture has to
 * be a gap in a real partition, not an omitted wall. The section test also
 * rejects a second floor even when perfectly flush with the required one. */
export function verifyInfill(h: SiteOpenSlab, mesh: SiteGeometry): boolean {
  const n = h.stations.length,
    y = h.entry.pose.position[1];
  const cells = [-h.halfDepth, ...h.stations, h.halfDepth];
  const order = new Map<string, number>();
  const panels = new Map<string, { at: number; bit: number }>();
  const piers = new Map<string, number>();
  const roof = cells.slice(1).map(() => 0);
  for (let i = 0; i <= n; i++) {
    const root = "cell." + bayId(i, n);
    order.set(root + ".floor.deck", i);
    const seat = h.stations[i - 1];
    if (seat === undefined) continue;
    const key = root + ".socket.join" + String(i - 1) + ".";
    for (const [part, bit] of [
      ["jamb.left", 1],
      ["jamb.right", 2],
      ["transom", 4],
    ] as const)
      panels.set(key + part + ".wall", { at: seat, bit });
  }
  const aisle = cells.slice(1).map((end, i) => ({ from: cells[i], to: end }));
  let last = h.halfDepth;
  for (const [slot, from, to] of h.approach) {
    if (
      order.has(slot) ||
      !Number.isFinite(from + to) ||
      Math.abs(from - last) > tolerance ||
      from >= to
    )
      return false;
    order.set(slot, aisle.length);
    aisle.push({ from, to });
    last = to;
  }
  const start = -(h.halfDepth - (h.stations[0] ?? 0)) / 2;
  const lines = [-radius, 0, radius].map((x) => ({
    x,
    spans: [] as { from: number; to: number }[],
  }));
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const region = order.get(run.part),
        panel = panels.get(run.part);
      const ceiling = run.part.endsWith(".ceiling.wall")
        ? order.get(run.part.replace(/\.ceiling\.wall$/u, ".floor.deck"))
        : undefined;
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
        const a = point(batch, i),
          b = point(batch, i + 1),
          c = point(batch, i + 2);
        const left = Math.min(a[0], b[0], c[0]),
          right = Math.max(a[0], b[0], c[0]);
        const back = Math.min(a[2], b[2], c[2]),
          front = Math.max(a[2], b[2], c[2]);
        const low = Math.min(a[1], b[1], c[1]),
          high = Math.max(a[1], b[1], c[1]);
        if (panel) {
          if (
            Math.max(Math.abs(back - panel.at), Math.abs(front - panel.at)) > tolerance ||
            (panel.bit === 4
              ? left >= -radius || right <= radius || low < y + sitePedestrian.height
              : low > y + tolerance ||
                high < y + sitePedestrian.height ||
                (panel.bit === 1 ? right >= -radius : left <= radius))
          )
            return false;
          piers.set(run.part, (piers.get(run.part) ?? 0) + 1);
        }
        if (ceiling !== undefined) {
          if (Math.max(Math.abs(low - y - h.height), Math.abs(high - y - h.height)) > tolerance)
            return false;
          roof[ceiling] = (roof[ceiling] ?? 0) + 1;
        }
        if (right < -radius || left > radius || front <= -h.halfDepth + tolerance) continue;
        if (
          front > start &&
          back < last &&
          high > y + tolerance &&
          low < y + sitePedestrian.height + sitePedestrian.skinMetres
        )
          return false;
        if (Math.abs(low - y) > tolerance || Math.abs(high - y) > tolerance) continue;
        const upward = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        if (upward <= 0) continue;
        // Only the exact structural faces count. A stray horizontal sheet
        // cannot substitute for a missing contact or cover a second slab.
        if (region === undefined) return false;
        const span = aisle[region];
        if (span?.from === undefined || back < span.from - tolerance || front > span.to + tolerance)
          return false;
        for (const line of lines) {
          const strip = cut(line.x, [a, b, c]);
          if (strip) line.spans.push(strip);
        }
      }
    }
  if (
    piers.size !== panels.size ||
    [...piers.values()].some((v) => v !== 2) ||
    roof.some((v) => v !== 4)
  )
    return false;
  for (const { spans } of lines) {
    let next = -h.halfDepth;
    for (const strip of spans.sort((a, b) => a.from - b.from || a.to - b.to)) {
      if (Math.abs(next - strip.from) > tolerance) return false;
      next = strip.to;
    }
    if (Math.abs(next - last) > tolerance) return false;
  }
  return true;
}
