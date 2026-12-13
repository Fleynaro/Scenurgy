import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  generalsQuartersGallery,
  quartersComponentCards,
} from "./levels/invisible-hand/generals-quarters";
import observationDeck, { deckComponentCards } from "./levels/invisible-hand/kit";
import { observationRouteGallery } from "./levels/invisible-hand/observation-route";
import { transferCorridorCards } from "./levels/invisible-hand/transfer-corridors";
import { turboliftGallery } from "./levels/invisible-hand/turbolifts";
import { walkInConsoleGallery } from "./props/invisible-hand/walk-in-console";
import { handGallery } from "./props/invisible-hand";
import { theedPalaceGallery } from "./levels/naboo/theed-palace";
import palaceInteriors, { palaceComponentCards } from "./levels/naboo/theed-palace/interiors";
import { palaceGallery } from "./props/theed-palace";
import { nabooHangarCards } from "./levels/naboo/theed-palace/hangar";
import { nabooN1Gallery } from "./spacecraft/ships/naboo-n1-starfighter";
import nabooRoyalStarship from "./spacecraft/ships/naboo-royal-starship/gallery";
import { powerHallGallery } from "./levels/naboo/theed-palace/power-core";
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
  generalsQuartersGallery,
  observationRouteGallery,
  ...transferCorridorCards,
  ...turboliftGallery,
  ...quartersComponentCards,
  observationDeck,
  ...deckComponentCards,
  ...handGallery(starWarsManifest),
  walkInConsoleGallery(starWarsManifest),
  palaceInteriors,
  ...palaceComponentCards,
  ...palaceGallery(starWarsManifest),
  ...nabooHangarCards,
  nabooRoyalStarship,
  nabooN1Gallery,
  walkway,
  consoleGallery(starWarsManifest),
] satisfies readonly GalleryBuilder[];
