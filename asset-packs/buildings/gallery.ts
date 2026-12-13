import industrial from "./industrial/gallery";
import commercial from "./commercial/gallery";
import apartments from "./apartments/gallery";
import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import houses from "./houses/gallery";

// The library discovers one entry per pack. Each family owns its preset images and editor.
const cards = [
  ...houses,
  ...apartments,
  ...commercial,
  ...industrial,
] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "landscape" });
