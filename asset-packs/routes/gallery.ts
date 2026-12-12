import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import bridges from "./bridges/gallery";
import { railBuilder } from "./rail";

// The Models worker auto-discovers this pack. These are previews, not World authorizations.
export default [...bridges, railBuilder] satisfies readonly GalleryBuilder[];
