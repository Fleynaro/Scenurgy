import type { GalleryModel } from "./gallery";
import {
  isMechanismAddress,
  isMechanismFraction,
  mechanismAddressKey,
  type MechanismAddress,
} from "./mechanisms";

/** One bank of equal-pressure radial outlets above one receiving plane.
 * The controller meters volume (not head), retaining the solved, collision-clear
 * paths at every setting. Apertures, dry geometry and fluid bounds are immutable. */
export interface GallerySpray extends MechanismAddress {
  readonly kind: "flow";
  readonly label: string;
  readonly initial: number;
  readonly durationTicks: number;
  /** Ordered outlet streams, evenly spaced in +X toward +Z around centre. */
  readonly parts: readonly string[];
  /** Projection-local X/Z origin, outlet radius and splash radius (metres). */
  readonly centre: readonly [number, number];
  readonly start: number;
  readonly end: number;
  /** Only the receiving pool at this Y gets impact waves. */
  readonly level: number;
  /** End-to-end time in seconds, derived from the actual trajectory. */
  readonly travel: number;
  /** Initial phase in turns. An optional existing rotary actuator owns it at runtime. */
  readonly phase: number;
  readonly distributor?: MechanismAddress;
}

/** A contiguous body of visible water. A vector is horizontal transport
 * (metres/second); absent for standing water. No volume or force simulation. */
export interface GalleryWater {
  readonly surfaces: readonly string[];
  readonly current?: readonly [number, number];
  readonly spray?: GallerySpray;
}

/** @param model - Completed worker projection with exact part addresses.
 * @param owners - All available sources, before any material draw partition.
 * @returns Stable water domains. Never infer liquid from tint or display name. */
export function waterDomains(model: GalleryModel, owners: ReadonlySet<string>) {
  const domains = new Map<string, number>();
  const fields = model.water;
  if (!fields) return domains;
  if (!Array.isArray(fields) || fields.length > 32) throw Error("Invalid water field count");
  const joints = new Set(model.mechanisms?.controls.map(mechanismAddressKey));
  const addresses = new Set([
    ...joints,
    ...(model.lightControls ?? []).map(mechanismAddressKey),
    ...(model.emissionControls ?? []).map(mechanismAddressKey),
  ]);
  function assign(parts: readonly string[], domain: number) {
    if (!Array.isArray(parts) || !parts.length || parts.length > 64)
      throw Error("Invalid water owners");
    for (const part of parts) {
      if (typeof part !== "string" || !owners.has(part) || domains.has(part))
        throw Error("Unknown or duplicate water owner");
      domains.set(part, domain);
    }
  }
  const pair = (v: readonly number[]) =>
    Array.isArray(v) &&
    v.length === 2 &&
    [v[0], v[1]].every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 100000);
  for (const [i, field] of (fields as readonly GalleryWater[]).entries()) {
    assign(field.surfaces, 2 * i);
    if (field.current !== undefined && (!pair(field.current) || Math.hypot(...field.current) > 30))
      throw Error("Invalid water transport");
    const s = field.spray;
    if (s === undefined) continue;
    if (
      !isMechanismAddress(s) ||
      (s.kind as string) !== "flow" ||
      !isMechanismFraction(s.initial) ||
      !isMechanismFraction(s.phase) ||
      typeof s.label !== "string" ||
      !s.label.trim() ||
      s.label.length > 120 ||
      !Number.isSafeInteger(s.durationTicks) ||
      s.durationTicks < 1 ||
      s.durationTicks > 3600 ||
      !pair(s.centre) ||
      !(s.start >= 0 && s.start < s.end && s.end <= 1000) ||
      !Number.isFinite(s.start) ||
      !Number.isFinite(s.end) ||
      !Number.isFinite(s.level) ||
      !Number.isFinite(s.travel) ||
      s.travel < 0.05 ||
      s.travel > 10 ||
      addresses.has(mechanismAddressKey(s)) ||
      (s.distributor !== undefined &&
        (!isMechanismAddress(s.distributor) || !joints.has(mechanismAddressKey(s.distributor))))
    )
      throw Error("Invalid water control");
    addresses.add(mechanismAddressKey(s));
    assign(s.parts, 2 * i + 1);
  }
  return domains;
}
