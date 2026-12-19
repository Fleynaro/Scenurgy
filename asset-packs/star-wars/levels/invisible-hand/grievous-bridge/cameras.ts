import type { GalleryStage } from "@scenurgy/asset-sdk";

/** Bridge cross-deck image match, in normalized room metres. The eye is on
 * the raised starboard walk and the target frames the aft centre line with
 * the stepped operator floor in between. The room-local tuple can be used
 * unchanged in the standalone builder or transformed with the ship mount.
 * Y is height above the aft passage, and Z is positive toward the bow.
 * Field of view is in radians, not degrees. */
export const grievousCrossDeckCamera = [
  6.8, 1, 2.4, -1.2, 0, -4, 1.1,
] as const satisfies NonNullable<GalleryStage["camera"]>;

/** A human-height eye above the lower forward deck, ahead of the primary
 * operator stations. Casting toward the bow at this angle crosses the
 * sloped survey pane, not a bulkhead or the obsolete outer blister.
 * The target intentionally lies outside the room: the installed ship's
 * actual bow surface provides the object in view. */
export const grievousBowCamera = [
  0.65, 0.8, 7.3, 0.65, -9.6, 40, 1.04,
] as const satisfies NonNullable<GalleryStage["camera"]>;
