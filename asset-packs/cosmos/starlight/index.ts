import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { StarBuilder } from "./star";
import { StarSkyBuilder } from "./sky";

/** Public, renderer-neutral gallery entries. Importing the catalog allocates no geometry. */
export const starlightGallery: readonly GalleryBuilder[] = [
  new StarBuilder(),
  new StarSkyBuilder(),
];
