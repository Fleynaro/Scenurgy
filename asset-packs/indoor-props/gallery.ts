import home from "./home/gallery";
import technical from "./technical/gallery";
import { galleryPracticals, stagedGallery } from "@scenurgy/asset-sdk";

/** Trusted presentation entry point. No world installation or placement authority. */
export default stagedGallery([...home, ...technical], (values, model) => ({
  profile: "deck",
  floor: "matte",
  // Decorative LEDs and screen pixels are not scene bulbs. The fixture controls
  // set emission; no material or display slider gets changed to fake its spill.
  ...(values.brightness
    ? { lights: galleryPracticals(model, "glow", 0.32 * Number(values.size)) }
    : {}),
}));
