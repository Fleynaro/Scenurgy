import { directions, address } from "../../site/lattice";
import type { SitePlan } from "../../site/model";
import { roadSection, roadSurface } from "../../site/road-profile";
import type { SitePoint } from "./stream";

/** @param plan - Measured road graph and immutable station heights. @param x - Quad's
 * first station column. @param z - Quad's first station row. @returns A cut height
 * for earth below the pedestrian envelope or undefined for an untouched terrain quad.
 * The four original station samples remain exact. Each road's upper bound is concave
 * inside its tile; any terrain triangle whose corners lie below it also lies below it. */
export function roadBed(plan: SitePlan, x: number, z: number) {
  const cs = plan.cellSize,
    { deckHalf, pathHalf } = roadSection(cs);
  const caps: { x: number; z: number; half: number; y: number; slopes: number[] }[] = [];
  for (const col of [x, x + 1])
    for (const row of [z, z + 1]) {
      const tile = plan.tiles[address(col, row, plan.size)];
      if (!tile?.road) continue;
      const half = tile.bridge ? deckHalf : pathHalf,
        y = roadSurface(tile.y, tile.bridge);
      const slopes = directions.map(([dx, dz]) => {
        const peer = plan.tiles[address(col + dx, row + dz, plan.size)];
        if (!peer?.road) return 0;
        const run = cs - half - (peer.bridge ? deckHalf : pathHalf);
        return Math.min(0, (roadSurface(peer.y, peer.bridge) - y) / run);
      });
      caps.push({
        x: (col + 0.5 - plan.size / 2) * cs,
        z: (row + 0.5 - plan.size / 2) * cs,
        half,
        y,
        slopes,
      });
    }
  if (!caps.length) return;
  return ([px, py, pz]: SitePoint): SitePoint => {
    let ceiling = py;
    for (const cap of caps) {
      const u = px - cap.x,
        v = pz - cap.z;
      if (Math.max(Math.abs(u), Math.abs(v)) > cs / 2 + 1e-9) continue;
      // The bed stays at least 2 cm below the running surface. At a four-way
      // shoulder both downhill cuts may apply; their sum stays below either arm.
      let y = cap.y - 0.02;
      for (let i = 0; i < directions.length; i++) {
        const [a, b] = directions[i] ?? [0, 0];
        y += Math.max(0, a * u + b * v - cap.half) * (cap.slopes[i] ?? 0);
      }
      ceiling = Math.min(ceiling, y);
    }
    return [px, ceiling, pz];
  };
}
