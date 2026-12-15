/** @param amount - Validated snow amount, from absent to continuous.
 * @param resistance - Local drying and shedding threshold, in [0,1].
 * @returns A smooth cover fraction; zero and one are exact end states. */
export function snowCover(amount: number, resistance: number): number {
  if (amount <= 0) return 0;
  if (amount >= 1) return 1;
  const fraction = Math.min(
    1,
    Math.max(0, (amount - resistance + 0.23) / 0.46),
  );
  return fraction * fraction * (3 - 2 * fraction);
}

/** @param base - Native sRGB roof pigment in RGB byte order.
 * @param coverage - Adherent snow fraction from zero through one.
 * @returns Neutral cold-white material pigment, not emissive and not lit.
 * Leave some character in the underlying roof even under a thick coat. */
export function snowyRoof(base: number, coverage: number): number {
  const t = 0.89 * coverage;
  const snow = 0xe2e6e9;
  const channel = (shift: number) =>
    Math.round(((base >> shift) & 255) * (1 - t) + ((snow >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
