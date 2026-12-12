import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import houses from "./houses/gallery";

// The library discovers one entry per pack. Each family owns its preset images and editor.
export default [...houses] satisfies readonly GalleryBuilder[];
