import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { planet } from "./planet";
import { smallBody } from "./small-body";

/** Stable, renderer-independent public gallery sources. Recipes are complete snapshots:
 * spread a preset's values and override the fields the director actually specified. */
export const worldsGallery: readonly GalleryBuilder[] = [planet, smallBody];
