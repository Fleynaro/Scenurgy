import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { theedPalaceGallery } from "./levels/theed-palace";
import palaceInteriors, { palaceComponentCards } from "./levels/theed-palace-interiors";
import observationDeck, { deckComponentCards } from "./levels/invisible-hand/kit";
import { handGallery } from "./props/invisible-hand";
import { palaceGallery } from "./props/theed-palace";
import { nabooHangarCards } from "./levels/naboo-hangar";
import { nabooN1Gallery } from "./spacecraft/ships/naboo-n1-starfighter";
import nabooRoyalStarship from "./spacecraft/ships/naboo-royal-starship/gallery";
import { powerHallGallery } from "./levels/theed-power-core";
import walkway from "./levels/walkway/gallery";
import { consoleGallery } from "./props/console";
import { starWarsManifest } from "./worker-assets";
import arclight from "./spacecraft/ships/cruiser/gallery";
import deathStar from "./spacecraft/stations/death-star/gallery";
import invisibleHand from "./spacecraft/ships/invisible-hand/gallery";
import laat from "./spacecraft/ships/laat/gallery";
import millenniumFalcon from "./spacecraft/ships/millennium-falcon/gallery";
import munificent from "./spacecraft/ships/munificent/gallery";
import imperial from "./spacecraft/ships/star-destroyer/gallery";
import venator from "./spacecraft/ships/venator/gallery";

/** Trusted preview discovery entry, loaded by the Model library worker. */
export default [
  arclight,
  venator,
  invisibleHand,
  millenniumFalcon,
  deathStar,
  laat,
  munificent,
  imperial,
  powerHallGallery,
  theedPalaceGallery,
  palaceInteriors,
  ...palaceComponentCards,
  ...palaceGallery(starWarsManifest),
  ...handGallery(starWarsManifest),
  observationDeck,
  ...deckComponentCards,
  ...nabooHangarCards,
  nabooRoyalStarship,
  nabooN1Gallery,
  walkway,
  consoleGallery(starWarsManifest),
] satisfies readonly GalleryBuilder[];
