import { cosmosHash, type CosmosVec3 as V } from "../geometry";
import { ramp, turn } from "./mesh";

/** @param seed - Address of this surface. @param count - Number of impact sites, not tessellation samples.
 * @param size - Largest chord radius, in body radii. @param depth - Artistic erosion control, zero is flat.
 * @returns A seam-free height and albedo sampler. Body-local impact sites never move during LOD changes.
 * Dot products avoid inverse trig and reject the common case with just three multiplies. */
export function impacts(seed: number, count: number, size: number, depth: number) {
  if (!Number.isInteger(count) || count < 0 || count > 180)
    throw new RangeError("Invalid site count");
  const sites = Array.from({ length: count }, (_, i) => {
    // Uniform y, not latitude, gives equal expected impacts per unit area. The first
    // site is a large basin; squared samples favour smaller scars among later impacts.
    const y = 2 * cosmosHash(seed, i, 1) - 1,
      r = Math.sqrt(1 - y * y),
      a = turn * cosmosHash(seed, i, 2);
    const radius = size * (i === 0 ? 1 : 0.13 + 0.75 * cosmosHash(seed, i, 3) ** 2);
    return { x: r * Math.cos(a), y, z: r * Math.sin(a), radius, scale: 2 / (radius * radius) };
  });
  return ([x, y, z]: V) => {
    let floor = 0,
      rim = 0,
      pit = 0,
      ejecta = 0;
    for (const s of sites) {
      // |p-c|²=2(1-p·c) on the unit sphere. 1.4 radii includes the fading outer ejecta.
      const q2 = (1 - (s.x * x + s.y * y + s.z * z)) * s.scale;
      if (q2 >= 1.4 ** 2) continue;
      const q = Math.sqrt(Math.max(0, q2)),
        bowl = ramp(1, 0.2, q),
        lip = ramp(0.21, 0, Math.abs(q - 1));
      // Maxima, not sums: intersecting craters cannot punch through a thin contact neck.
      floor = Math.max(floor, s.radius * bowl);
      rim = Math.max(rim, s.radius * lip);
      pit = Math.max(pit, bowl);
      ejecta = Math.max(ejecta, ramp(1.4, 1, q) * ramp(0.8, 1, q));
    }
    // A fresh simple bowl can cut down to 35% of its radius; its rim rises much less.
    return {
      offset: depth * (0.095 * rim - 0.35 * floor),
      value: 1 + 0.42 * ejecta - 0.34 * pit,
      mark: pit > 0.12 ? "basins" : ejecta > 0.25 ? "ejecta" : "",
    };
  };
}
