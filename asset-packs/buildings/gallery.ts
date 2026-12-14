import industrial from "./industrial/gallery";
import commercial from "./commercial/gallery";
import apartments from "./apartments/gallery";
import { stagedGallery, withGalleryFracture, type GalleryBuilder } from "@scenurgy/asset-sdk";
import houses from "./houses/gallery";

// The library discovers one entry per pack. Each family owns its preset images and editor.
const cards = [
  ...houses,
  ...apartments,
  ...commercial,
  ...industrial,
] satisfies readonly GalleryBuilder[];

const inspect = cards.map((card) =>
  withGalleryFracture(card, { buildEnabled: (values) => card.build(values, true) }),
);
export default stagedGallery(inspect, { profile: "landscape" });
