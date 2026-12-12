import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import buses from "./buses/gallery";
import trucks from "./trucks/gallery";
import automobiles from "./automobiles/gallery";

// Discovery looks one directory below asset-packs. Keep controls, presets and
// their thumbnail URLs relative to the family that owns them.
export default [...automobiles, ...trucks, ...buses] satisfies readonly GalleryBuilder[];
