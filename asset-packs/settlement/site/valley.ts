import type { FrontierPort } from "./frontier";
import { readGround, type SiteGroundProvider } from "./relief";
import type { SiteRequest } from "./model";

/** The first two six-station guide intervals after the axial join are
 * historical. They preserve the first eight rows AND both bank stencils.
 * @param ports - Existing independently measured survey outlets.
 * @param provider - Signed terrain, never recursively the finished river.
 * @param request - Original physical scale and relief limits.
 * @param seed - Signed surface identity.
 * @returns An optional guide sampler, not a second hydrology grant.
 * Retain the original course when a road, corner cut, low relief or
 * another channel would prevent a full dry bank around the envelope. */
export function valleyGuides(
  ports: readonly FrontierPort[],
  provider: SiteGroundProvider,
  request: SiteRequest,
  seed: number,
) {
  if (!ports.length || !request.relief) return;
  const readers = new Map<FrontierPort, (k: number, prior: number) => number>();
  for (const p of ports) {
    const cross = p.out[0] === 0 ? 0 : 1;
    const middle = p.at[cross];
    if (
      p.kind !== "river" ||
      p.swing < 1 ||
      p.swing > 2 ||
      middle - p.swing < 1 ||
      middle + p.swing >= request.size - 1 ||
      ports.some(
        (q) =>
          p !== q &&
          p.out[0] === q.out[0] &&
          p.out[1] === q.out[1] &&
          Math.abs(q.at[cross] - middle) < p.swing + q.swing + 3,
      )
    )
      return;
    // The 12x12 sampler plus both diagonal probes and each previous
    // elbow touch at most five consecutive guide indices. A miss simply
    // recomputes the identical height comparison; no history of visits.
    const slots: { k: number; offset: number }[] = [];
    readers.set(p, (k, prior) => {
      if (k <= 2) return prior;
      const slot = k % 6,
        saved = slots[slot];
      if (saved?.k === k) return saved.offset;
      const depth = 2 + 6 * k;
      const x = p.at[0] + depth * p.out[0],
        z = p.at[1] + depth * p.out[1];
      let offset = 0,
        best = Infinity;
      for (let turn = -p.swing; turn <= p.swing; turn++) {
        const a = x + (cross === 0 ? turn : 0),
          b = z + (cross === 1 ? turn : 0);
        // Prefer the old meander for nearly equal saddles. The penalty
        // is measured in metres, like the terrain being compared.
        const ground = readGround(provider, request, seed, a, b, Infinity);
        const cost = ground.y + 0.1 * request.cellSize * Math.abs(turn - prior);
        if (cost < best) {
          offset = turn;
          best = cost;
        }
      }
      if (!Number.isFinite(best) || Math.abs(offset) > p.swing)
        throw Error("Missing bounded river course");
      slots[slot] = { k, offset };
      return offset;
    });
  }
  return (port: FrontierPort, k: number, prior: number) => {
    const choose = readers.get(port);
    if (!choose) throw Error("Foreign valley outlet");
    return choose(k, prior);
  };
}
