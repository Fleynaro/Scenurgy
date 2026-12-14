/** Authored response to contact in an ephemeral gameplay sandbox.
 * The threshold is a virtual-game approach speed in metres per second, not
 * structural engineering data. Absence means a stationary solid proxy. */
export interface GalleryContactResponse {
  readonly kind: "breakaway";
  readonly speed: number;
}

/** Bound optional metadata before sending it to an independent scene host.
 * @param value - Untrusted fixture declaration or worker data.
 * @returns Whether it is exactly the supported portable data shape. */
export function isGalleryContactResponse(value: unknown): value is GalleryContactResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const raw = value as Record<string, unknown>;
  return (
    Object.keys(raw).length === 2 &&
    Object.hasOwn(raw, "kind") &&
    Object.hasOwn(raw, "speed") &&
    raw.kind === "breakaway" &&
    typeof raw.speed === "number" &&
    Number.isFinite(raw.speed) &&
    raw.speed >= 1 &&
    raw.speed <= 50
  );
}
