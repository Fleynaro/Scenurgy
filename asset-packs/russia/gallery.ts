import { stagedGallery } from "@scenurgy/asset-sdk";
import automobiles from "./automobiles/gallery";
import khrushchyovka from "./khrushchyovka/gallery";

import brezhnevka from "./brezhnevka/gallery";
import izba from "./izba/gallery";
import garages from "./garages/gallery";
import privateHomes from "./private-homes/gallery";
import historic from "./historic/gallery";
import stalinka from "./stalinka/gallery";

import church from "./church/gallery";
import saintBasil from "./saint-basil/gallery";

import shoppingCentre from "./shopping-centre/gallery";

import tvTower from "./tv-tower/gallery";

import theatre from "./theatre/gallery";

import civic from "./civic-commercial/gallery";
import skyscrapers from "./skyscrapers/gallery";

/** One cross-pack daylight stage. Geometry is constructed only on selection. */
export default stagedGallery(
  [
    ...khrushchyovka,
    ...brezhnevka,
    ...stalinka,
    ...izba,
    ...garages,
    ...privateHomes,
    ...historic,
    ...church,
    ...saintBasil,
    ...shoppingCentre,
    ...tvTower,
    ...theatre,
    ...civic,
    ...skyscrapers,
    ...automobiles,
  ],
  {
    profile: "landscape",
  },
);
