import industrial from "./industrial/gallery";
import commercial from "./commercial/gallery";
import apartments from "./apartments/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import houses from "./houses/gallery";

// The library discovers one entry per pack. Each family owns its preset images and editor.
export default [
  ...houses,
  ...apartments,
  ...commercial,
  ...industrial,
] satisfies readonly GalleryBuilder[];
