import { stagedGallery } from "@scenurgy/asset-sdk";
import khrushchyovka from "./khrushchyovka/gallery";

import brezhnevka from "./brezhnevka/gallery";
import izba from "./izba/gallery";
import stalinka from "./stalinka/gallery";

/** One cross-pack daylight stage. Geometry is constructed only on selection. */
export default stagedGallery([...khrushchyovka, ...brezhnevka, ...stalinka, ...izba], {
  profile: "landscape",
});
