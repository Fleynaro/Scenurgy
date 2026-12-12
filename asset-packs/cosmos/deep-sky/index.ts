import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { GalaxyBuilder } from "./galaxy";
import { NebulaBuilder } from "./nebula";

/** Synchronous worker-local deep-sky builders. Composition injects these public
 * descriptors by stable ID rather than depending on internal morphology code. */
export const deepSkyGallery: readonly GalleryBuilder[] = [new GalaxyBuilder(), new NebulaBuilder()];
