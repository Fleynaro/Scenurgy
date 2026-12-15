import { stagedGallery } from "@scenurgy/asset-sdk";
import { editable } from "@scenurgy/vehicles-pack/editable";
import niva from "./lada-niva/gallery";
import zil from "./zil/gallery";
import survey from "./vaz-2105-survey/gallery";
import samaraII from "./vaz-2114/gallery";
import samara from "./vaz-2108/gallery";
import ten from "./vaz-2110/gallery";
import sedan from "./vaz-2105/gallery";

/** Keep the display deck and lamps when selected through either Models or Drive. */
export default stagedGallery(
  [...editable("automobiles", [sedan, samara, ten, samaraII]), survey, niva, zil],
  {
    profile: "deck",
  },
);
