import { stagedGallery } from "@scenurgy/asset-sdk";
import { editable } from "@scenurgy/vehicles-pack/editable";
import sedan from "./vaz-2105/gallery";

/** Keep the display deck and lamps when selected through either Models or Drive. */
export default stagedGallery(editable("automobiles", [sedan]), { profile: "deck" });
