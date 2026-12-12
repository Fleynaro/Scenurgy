import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { worldsGallery } from "./worlds";
import { starlightGallery } from "./starlight";
import { deepSkyGallery } from "./deep-sky";
import { makeSystemGallery } from "./system";

// The scene composer receives the same installed families as the model
// viewer. A change to a child's controls or geometry cannot select an
// alternate “system-only” builder.
const bodies: readonly GalleryBuilder[] = [
  ...worldsGallery,
  ...starlightGallery,
  ...deepSkyGallery,
];

export default Object.freeze([...bodies, makeSystemGallery(bodies)]);
