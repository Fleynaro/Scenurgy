import { withGalleryFracture, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { liveSpacecraft } from "../systems";
import type { frames } from "./frames";

/** @param card - An installed standalone spacecraft (not its World edition).
 * @param frame - Explicit physical kit selected by its builder registration.
 * @returns The same card with a flight-only projection. Keep the owner lists
 * and stock projector out of normal inspection and catalogue discovery. */
export function airframe(card: GalleryBuilder, frame: keyof typeof frames) {
  return withGalleryFracture(liveSpacecraft(card, frame), async (model, values) => {
    const [{ frames }, { fractureShip }] = await Promise.all([
      import("./frames"),
      import("./stock"),
    ]);
    return fractureShip(model, frames[frame], values);
  });
}
