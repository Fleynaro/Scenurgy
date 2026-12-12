import home from "./home/gallery";
import technical from "./technical/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Trusted presentation entry point. No world installation or placement authority. */
export default [...home, ...technical] satisfies readonly GalleryBuilder[];
