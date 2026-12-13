import { stagedGallery } from "@scenurgy/asset-sdk";
import { families, animalsManifest } from "./index";

// Existing real default previews remain passive. A species without a local
// Models capture keeps the normal on-demand card instead of borrowing a photo.
const renders = new Map([
  ["bird", new URL("./birds/gallery-reference.jpg", import.meta.url).href],
  ["dog", new URL("./dogs/gallery-reference.jpg", import.meta.url).href],
  ["horse", new URL("./horses/gallery-reference.jpg", import.meta.url).href],
  ["snake", new URL("./snakes/gallery-reference.jpg", import.meta.url).href],
]);

/** All examples go through ordinary recipe verification and transfer. */
const cards = families.map((f) => {
  const card = f.card(animalsManifest);
  const previewImage = renders.get(card.id);
  return previewImage ? { ...card, previewImage } : card;
});

export default stagedGallery(cards, { profile: "landscape" });
