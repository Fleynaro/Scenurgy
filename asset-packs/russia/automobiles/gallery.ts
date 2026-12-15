import { stagedGallery } from "@scenurgy/asset-sdk";
import { editable } from "@scenurgy/vehicles-pack/editable";
import samara from "./vaz-2108/gallery";
import sedan from "./vaz-2105/gallery";

/** Keep the display deck and lamps when selected through either Models or Drive. */
export default stagedGallery(editable("automobiles", [sedan, samara]), { profile: "deck" });
