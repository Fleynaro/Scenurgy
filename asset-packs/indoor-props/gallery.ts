import home from "./home/gallery";
import technical from "./technical/gallery";
import { galleryPracticals, stagedGallery } from "@scenurgy/asset-sdk";

/** Trusted presentation entry point. No world installation or placement authority. */
export default [
  ...stagedGallery(home, { profile: "deck", floor: "matte" }),
  ...technical.flatMap((article) =>
    stagedGallery([article], (values, model) => ({
      profile: "deck",
      // A horizontal shadow receiver under a suspended shade makes the lamp
      // look like it is standing on its lenses. Keep the same studio lighting,
      // but frame underside-mounted stock from below its measured centre.
      ...(article.mount
        ? { floor: "none" as const, elevation: article.mount === "ceiling" ? -0.34 : 0.06 }
        : { floor: "matte" as const }),
      // Decorative LEDs and screen pixels are not scene bulbs. The fixture
      // controls set emission; no slider gets changed to fake its spill.
      ...(values.brightness
        ? { lights: galleryPracticals(model, "glow", 0.32 * Number(values.size)) }
        : {}),
    })),
  ),
];
