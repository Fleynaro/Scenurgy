import type { GalleryEmissionControl } from "./gallery-overlays";

/** An explicitly wired group, never inferred from an arbitrary glowing colour.
 * Named mechanical owners may carry one of these circuits while they move. */
export interface GalleryEmitterBank {
  /** Stable path supplied by the owning fixture or module. */
  readonly path: readonly string[];
  /** Human-readable circuit purpose, not command identity. */
  readonly label: string;
  /** Physical finish key. Other stock on the same owner stays unchanged. */
  readonly material: string;
  /** Real owners surviving this projection, before fracture refinement. */
  readonly parts: readonly string[];
  /** Generated full-output multiplier. Zero means initially dark. */
  readonly emission: number;
  /** Positive rated multiplier for fitted but initially off hardware only.
   * Omit when zero emission means broken or unavailable hardware. */
  readonly standbyEmission?: number;
  /** Optional local action key; defaults to brightness. */
  readonly id?: string;
}

/** @param bank - Declared wiring from one surveyed group of emission slots.
 * @returns Live normalized targets, not extra scene lights. Repeated triangles
 * and disconnected strips can belong to one emitter. Keep the visual bank
 * together up to the SDK's 128-owner limit; split unusually large signs or
 * architectural runs in stable owner order, independent of triangle batching.
 * No material, SW/GPU buffer, observation or signed recipe is mutated here. */
export function galleryEmitterBanks(bank: GalleryEmitterBank): GalleryEmissionControl[] {
  const { emission, standbyEmission, material, path, label, id = "brightness" } = bank;
  if (
    !Number.isFinite(emission) ||
    emission < 0 ||
    emission > 64 ||
    (standbyEmission !== undefined &&
      (!Number.isFinite(standbyEmission) || standbyEmission <= 0 || standbyEmission > 64))
  )
    throw RangeError("Invalid emitter rating");
  const rated = emission || standbyEmission;
  if (!rated || !bank.parts.length) return [];
  const parts = [...new Set(bank.parts)].sort();
  const controls: GalleryEmissionControl[] = [];
  for (let i = 0; i < parts.length; i += 128) {
    const suffix = "bank." + String(i / 128 + 1);
    controls.push({
      kind: "emission",
      id,
      label,
      path: i ? [...path, suffix] : path,
      parts: parts.slice(i, i + 128),
      initial: emission ? 1 : 0,
      // A short fade (150 ms at the existing 60 Hz clock) remains reversible.
      durationTicks: 9,
      ratings: [{ material, emission: rated }],
    });
  }
  return controls;
}
