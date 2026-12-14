import { locomotionClips } from "@scenurgy/animations-pack/animals";
import { stagedGallery } from "@scenurgy/asset-sdk";
import { horseInspection, horses } from "./horses";
import { importedHorses } from "./imported-horse";
import { families, animalsManifest } from "./index";

// Existing real default previews remain passive. A species without a local
// Models capture keeps the normal on-demand card instead of borrowing a photo.
const renders = new Map([
  ["bird", new URL("./birds/gallery-reference.jpg", import.meta.url).href],
  ["dog", new URL("./dogs/gallery-reference.jpg", import.meta.url).href],
  ["horse", new URL("./horses/gallery-reference.jpg", import.meta.url).href],
  ["imported-horse", new URL("./imported-horse/gallery-reference.jpg", import.meta.url).href],
  ["snake", new URL("./snakes/gallery-reference.jpg", import.meta.url).href],
]);

// All examples go through ordinary recipe verification and transfer.
// A separate Gallery builder; never rebind an already sealed Horse recipe.
const cards = [...families, importedHorses].map((f) => {
  const card = (f === horses ? horseInspection : f).card(animalsManifest);
  const previewImage = renders.get(card.id);
  return previewImage ? { ...card, previewImage } : card;
});

const previews = cards.map((card) => ({
  ...card,
  async build(...args: Parameters<typeof card.build>) {
    const model = await card.build(...args);
    const rig = model.rig;
    if (!rig) return model;
    // Models can improve authored playback without altering the native
    // clips stored by the immutable released animal recipe.
    const clips = locomotionClips(rig);
    const attention = { joint: "head", yaw: Math.PI / 9, pitch: Math.PI / 15 };
    return { ...model, rig: { ...rig, clips, attention } };
  },
}));
export default stagedGallery(previews, { profile: "landscape" });
