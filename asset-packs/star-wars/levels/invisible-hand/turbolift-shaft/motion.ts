import type { GalleryModel } from "@scenurgy/asset-sdk";
import { sealedLiftModel } from "../turbolifts/motion";
import type { buildExpressTurbolift } from "./index";

/** Follow the same sealed shaft contract as the modular service lift. */
export function expressTravelModel(
  fitted: Awaited<ReturnType<typeof buildExpressTurbolift>>,
  preview: GalleryModel,
): GalleryModel {
  return sealedLiftModel(fitted, preview, "Express turbolift");
}
