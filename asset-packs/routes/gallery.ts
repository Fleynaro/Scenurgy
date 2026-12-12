import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import bridges from "./bridges/gallery";
import roadway from "./roadway/gallery";
import { railBuilder } from "./rail";

// The Models worker auto-discovers this pack. These are previews, not World authorizations.
export default [...bridges, ...roadway, railBuilder] satisfies readonly GalleryBuilder[];
