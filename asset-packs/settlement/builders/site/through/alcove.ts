import { noise, type SitePoint } from "../stream";

/** @param axial - Original sills, required excursions and axial pivots.
 * @param seed - Bound to the placed owner, independent of load order.
 * @returns One extra place to stand inside the same band of rock. Never
 * change a station count: the footprint, atlas, draws, semantic owners
 * and collision triangle count are all the opposed edition's. */
export function alcove(axial: readonly SitePoint[], seed: number) {
  const waves = (axial.length - 1) / 4;
  const peak = 2 + 4 * Math.floor(noise(seed, 1, 821) * waves);
  const crest = axial[peak];
  if (!crest || !crest[0]) throw Error("Missing transverse excursion");
  // Only the inside bank can spend more than the 4 m outer allowance.
  // Relative to the centre line the chamber reaches back towards the
  // parcel axis, never towards another owner's grade.
  const direction = -Math.sign(crest[0]);
  const swelling = 2.55 + 0.85 * noise(seed, peak, 822);
  const rail = axial.map(([x, y, z], i): SitePoint => {
    if (i % 2 === 0) return [x, y, z];
    const forward = i % 4 === 1 ? 1 : -1,
      pivot = axial[i - forward],
      tip = axial[i + forward];
    if (!pivot || !tip) throw Error("Unpaired shoulder");
    // Between axis and crest the shoulder uses 35–65% of the run,
    // reaching a little farther sideways. Chord slope <=
    // (0.35+0.16)/(2*0.35) < pi/4, even on the shortest lawful pitch.
    const t = 0.5 + (noise(seed, i, 823) < 0.5 ? -1 : 1) * (0.065 + 0.085 * noise(seed, i, 824));
    const xT = t + 0.06 + 0.1 * noise(seed, i, 825);
    return [tip[0] * xT, y, pivot[2] + (tip[2] - pivot[2]) * t];
  });
  return {
    rail,
    /** @param i - Ordinal of this cross-section. @param bed - Existing
     * transverse half-width. @param n - Existing roof tessellation.
     * @returns Four ordered floor knots and the same number of vault
     * segments. Only the central shoulder and neighbours open into a
     * flat shelf. It extends beyond the full walker strip; distant rock
     * stays irregular. The reader must prove this on actual triangles. */
    section(i: number, bed: number, n: number) {
      const p = rail[i];
      if (!p) throw Error("Missing station");
      const [x, y, z] = p,
        d = Math.abs(i - peak),
        widen = d === 0 ? 1 : d === 1 ? 0.58 : 0;
      const cap = i === 0 || i === rail.length - 1;
      function toe(sign: -1 | 1): SitePoint {
        const inside = sign === direction && widen > 0;
        const shoulder = 2.29 + 0.62 * noise(seed, sign * i, 826 + sign);
        const reach = shoulder + (inside ? widen * swelling : 0);
        const rise = cap || inside ? 0 : 0.16 + 0.62 * noise(seed, i, 830 + sign);
        return [x + sign * reach, y + rise, z];
      }
      const right = toe(1),
        left = toe(-1);
      const floor: SitePoint[] = [right, [x + bed, y, z], [x - bed, y, z], left];
      const arch = [right];
      const crown = 2.84 + 0.36 * widen + 0.19 * noise(seed, i, 832);
      const phase = 2 * Math.PI * noise(seed, i, 833);
      const exponent = 0.66 + 0.17 * noise(seed, i, 834);
      // Station-specific vertical erosion keeps each side monotone in
      // projected X and attached at the exact same toe as the floor.
      // The roof stays below 3.67 m above the 4.10 m minimum cut.
      for (let j = 1; j < n; j++) {
        const angle = (Math.PI * j) / n,
          u = Math.cos(angle),
          point = u > 0 ? right : left;
        const span = Math.abs(point[0] - x);
        const roll = Math.sin(angle) ** exponent;
        const height =
          crown + 0.16 * Math.cos(angle * 3 + phase) + 0.11 * Math.sin(angle * 5 - phase);
        arch.push([x + span * u, point[1] * (1 - roll) + (y + height) * roll, z]);
      }
      arch.push(left);
      return { floor, arch };
    },
  };
}
