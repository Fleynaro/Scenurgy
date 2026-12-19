import { ahsokaOriginalGallery } from "./characters/ahsoka-original/gallery";
import { clonePhaseOneGallery } from "./characters/clone-trooper-phase-i/gallery";
import { localStormtrooper } from "./characters/stormtrooper/gallery";
import { airframe } from "./spacecraft/shared/fracture/card";
import { stagedGallery, withGalleryFracture, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { cityCards } from "./city";
import { terrainCards } from "./levels/mustafar/terrain";
import { mustafarCards } from "./levels/mustafar";
import { mb2StarDestroyerCard } from "./levels/mb2-sdestroyer";
import { shipLayoutGallery } from "./levels/invisible-hand/ship-layout";
import { broadsideCards } from "./levels/invisible-hand/broadside-gun-deck";
import { expressTurboliftGallery } from "./levels/invisible-hand/turbolift-shaft";
import { broadsidePropCards } from "./props/invisible-hand/broadside-deck";
import { escapeGalleryCards } from "./levels/invisible-hand/escape-pod-gallery";
import { escapePodSceneGallery } from "./levels/invisible-hand/escape-pod-gallery/scene/gallery";
import { escapePodCards } from "./props/invisible-hand/escape-pod-hatch";
import { bridgeShellCards } from "./levels/invisible-hand/command-bridge";
import { grievousBridgeGallery } from "./levels/invisible-hand/grievous-bridge/gallery";
import { bridgeFittingCards } from "./props/invisible-hand/command-bridge-fittings";
import { mainHangarCards } from "./levels/invisible-hand/main-hangar";
import hangarDeck, { hangarDeckCards } from "./levels/invisible-hand/main-hangar-deck";
import { mainHangarSceneGallery } from "./levels/invisible-hand/main-hangar-scene";
import { hangarEquipmentCards } from "./props/invisible-hand/hangar-equipment";
import { droidGallery } from "./props/droids";
import { lightsaberGallery } from "./props/lightsabers";
import { nimbusGallery } from "./spacecraft/ships/alpha3-vwing";
import { arrowGallery } from "./spacecraft/ships/a-wing";
import { hammerGallery } from "./spacecraft/ships/hammerhead";
import { delta7Gallery } from "./spacecraft/ships/delta-7";
import { eta2Gallery } from "./spacecraft/ships/eta-2-jedi-starfighter";
import { tieFighterGallery } from "./spacecraft/ships/tie-fighter";
import { tieInterceptorGallery } from "./spacecraft/ships/tie-interceptor";
import { tieBomberGallery } from "./spacecraft/ships/tie-bomber";
import { triGallery } from "./spacecraft/ships/droid-tri-fighter";
import { arc170Gallery } from "./spacecraft/ships/arc-170";
import { firesprayGallery } from "./spacecraft/ships/slave-i";
import { torrentGallery } from "./spacecraft/ships/v19-torrent";
import { xWingGallery } from "./spacecraft/ships/x-wing";
import { remakeGallery } from "./spacecraft/ships/lambda-remake/gallery";
import { lambdaGallery } from "./spacecraft/ships/lambda";
import { yWingGallery } from "./spacecraft/ships/y-wing";
import { vultureDroidGallery } from "./spacecraft/ships/vulture-droid";
import { juggernautGallery } from "./vehicles/ground/juggernaut";
import { barcGallery } from "./vehicles/ground/barc-speeder";
import { aatGallery } from "./vehicles/ground/aat";
import { ig227Gallery } from "./vehicles/ground/ig-227";
import { mttGallery } from "./vehicles/ground/mtt";
import { atAtGallery } from "./vehicles/ground/at-at";
import { og9Gallery } from "./vehicles/ground/og-9";
import { atTeGallery } from "./vehicles/ground/at-te";
import { atStGallery } from "./vehicles/ground/at-st";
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
import { theedCityCards } from "./levels/naboo/theed-city";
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
import { lucrehulkGallery } from "./spacecraft/ships/lucrehulk";
import { hmpGallery } from "./spacecraft/ships/hmp-droid-gunship";
import { cr90Gallery } from "./spacecraft/ships/cr90";
import { mc75Gallery } from "./spacecraft/ships/mc75";
import { frigateGallery } from "./spacecraft/ships/nebulon-b/gallery";
import { acclamatorGallery } from "./spacecraft/ships/acclamator";
import { mc80Gallery } from "./spacecraft/ships/mon-cal";
import imperial from "./spacecraft/ships/star-destroyer/gallery";
import { jediLiftCards } from "./levels/jedi-temple/lift";
import { jediAssemblyCards } from "./levels/jedi-temple/assembly";
import { jediAnnexCards } from "./levels/jedi-temple/annex";
import { templeHangarCards } from "./levels/jedi-temple/hangar";
import { templeCorridorCards } from "./levels/jedi-temple/corridors";
import { jediHallCards } from "./levels/jedi-temple/halls";
import { jediTowerCards } from "./levels/jedi-temple/towers";
import { deathStarFlightCards } from "./levels/death-star/flight";
import { stationCards } from "./levels/death-star/station";
import { liveSpacecraft } from "./spacecraft/shared/systems";
import { venatorInspectionCard } from "./levels/venator/installation";
import { venatorHangarCards } from "./levels/venator/hangars";
import { venatorBridgeCards } from "./levels/venator/bridge";
import { replacementBridgeCard } from "./levels/venator/replacement-bridge/gallery";
import { venatorLiftCards } from "./levels/venator/lift";
import { venatorPassageCards } from "./levels/venator/passages";
import { venatorRoomCards } from "./levels/venator/rooms";
import { venatorLayoutCard } from "./levels/venator/layout";

/** The editor projects a single subject with the same physical recipe in
 * every context. Only a genuine landing-feet control changes the presentation
 * of retractable craft. A parked fixture always rests in a deck inspection;
 * neither preset names nor catalogue IDs select the shot.
 * @param cards - Provider-owned stationary objects. @returns Decorated cards. */
const onDeck = (cards: readonly GalleryBuilder[]) => stagedGallery(cards, { profile: "deck" });

/** @param cards - Airframes that accept independent gear controls.
 * @returns A deck with support under extended feet, orbit otherwise. */
const retractable = (cards: readonly GalleryBuilder[]) =>
  stagedGallery(cards, ({ gear, landingGear }) => ({
    profile: gear === true || landingGear === true ? "deck" : "orbit",
  }));

/** Trusted preview discovery entry, loaded by the Model library worker. */
const cards: readonly GalleryBuilder[] = [
  ...stagedGallery(
    [
      airframe(arclight, "arclight"),
      liveSpacecraft(venatorInspectionCard, "venator"),
      airframe(invisibleHand, "hand"),
      airframe(millenniumFalcon, "falcon"),
      airframe(deathStar, "station"),
      airframe(laat, "laat"),
      airframe(munificent, "munificent"),
      airframe(imperial, "imperial"),
      airframe(hmpGallery, "hmp"),
      airframe(cr90Gallery, "cr90"),
      airframe(mc75Gallery, "mc75"),
      airframe(frigateGallery, "ef76"),
      airframe(acclamatorGallery, "acclamator"),
      airframe(mc80Gallery, "mc80"),
    ],
    { profile: "orbit" },
  ),
  ...stagedGallery([airframe(lucrehulkGallery, "lucrehulk")], ({ gear, ring }) => ({
    profile: gear === 1 && ring === false ? "deck" : "orbit",
  })),
  ...cityCards,
  ...terrainCards,
  ...mustafarCards,
  mb2StarDestroyerCard,
  clonePhaseOneGallery,
  ahsokaOriginalGallery,
  ...localStormtrooper(),
  powerHallGallery,
  theedPalaceGallery,
  ...theedCityCards,
  generalsQuartersGallery,
  observationRouteGallery,
  grievousBridgeGallery,
  escapePodSceneGallery,
  ...escapeGalleryCards,
  ...onDeck(escapePodCards(starWarsManifest)),
  expressTurboliftGallery,
  ...templeCorridorCards,
  ...jediHallCards(starWarsManifest),
  ...jediTowerCards,
  ...jediAssemblyCards(starWarsManifest),
  ...jediLiftCards(starWarsManifest),
  ...jediAnnexCards(starWarsManifest),
  ...templeHangarCards,
  ...deathStarFlightCards,
  ...stationCards,
  venatorLayoutCard,
  ...venatorHangarCards,
  ...venatorBridgeCards,
  replacementBridgeCard,
  ...venatorLiftCards,
  ...venatorPassageCards,
  ...venatorRoomCards,
  shipLayoutGallery,
  ...broadsideCards(starWarsManifest),
  ...onDeck(broadsidePropCards(starWarsManifest)),
  ...bridgeShellCards,
  ...onDeck(bridgeFittingCards(starWarsManifest)),
  mainHangarSceneGallery,
  ...mainHangarCards,
  hangarDeck,
  ...hangarDeckCards,
  ...onDeck(hangarEquipmentCards(starWarsManifest)),
  ...onDeck(droidGallery(starWarsManifest)),
  lightsaberGallery,
  ...stagedGallery([airframe(nimbusGallery, "nimbus")], ({ park }) => ({
    profile: park === 100 ? "deck" : "orbit",
  })),
  ...stagedGallery([airframe(arrowGallery, "arrow")], ({ park }) => ({
    profile: park === 100 ? "deck" : "orbit",
  })),
  hammerGallery,
  // Models v9 is not the legacy procedural collision/fracture projection.
  eta2Gallery,
  ...retractable([airframe(delta7Gallery, "delta")]),
  airframe(tieFighterGallery, "fighter"),
  airframe(tieInterceptorGallery, "interceptor"),
  airframe(tieBomberGallery, "bomber"),
  ...stagedGallery([airframe(remakeGallery, "lambda")], ({ gearTravel, fold }) => ({
    profile: gearTravel === 100 && typeof fold === "number" && fold >= 60 ? "deck" : "orbit",
  })),
  // Extended feet alone should not put the deck through deployed wings.
  ...stagedGallery([airframe(lambdaGallery, "lambda")], ({ gear, fold }) => ({
    profile: gear === true && typeof fold === "number" && fold >= 60 ? "deck" : "orbit",
  })),
  ...stagedGallery([airframe(triGallery, "tri")], { profile: "orbit" }),
  ...retractable([
    airframe(arc170Gallery, "arc"),
    airframe(firesprayGallery, "firespray"),
    airframe(xWingGallery, "xwing"),
    airframe(yWingGallery, "ywing"),
  ]),
  ...stagedGallery([airframe(torrentGallery, "torrent")], ({ park }) => ({
    profile: park === 100 ? "deck" : "orbit",
  })),
  ...onDeck([airframe(vultureDroidGallery, "vulture"), mttGallery, atAtGallery]),
  ...onDeck([og9Gallery]),
  ...onDeck([atTeGallery, atStGallery]),
  juggernautGallery,
  ...onDeck([barcGallery]),
  ...onDeck([aatGallery]),
  ...onDeck([ig227Gallery]),
  ...transferCorridorCards,
  ...turboliftGallery,
  ...quartersComponentCards,
  observationDeck,
  ...deckComponentCards,
  ...onDeck(handGallery(starWarsManifest)),
  ...onDeck([walkInConsoleGallery(starWarsManifest)]),
  palaceInteriors,
  ...palaceComponentCards,
  ...onDeck(palaceGallery(starWarsManifest)),
  ...nabooHangarCards,
  ...retractable([airframe(nabooRoyalStarship, "royal")]),
  ...stagedGallery([airframe(nabooN1Gallery, "n1")], { profile: "orbit" }),
  walkway,
  ...onDeck([consoleGallery(starWarsManifest)]),
] satisfies readonly GalleryBuilder[];

import { inspectLevel } from "./levels/shared/view";
import { finishInspection } from "./shared/finish";

// The ordinary room path can retain a private construction for its
// anchored furniture. Loose fittings with authored inspection geometry
// must project the *selected* optical ranges, not rebuild at Standard.
function withLevelDamage(card: GalleryBuilder) {
  if (card.category !== "Levels" || card === mb2StarDestroyerCard) return card;
  if (card.buildGeometry)
    return withGalleryFracture(card, async (model) => {
      const { interiorProjection } = await import("./levels/shared/fracture");
      return interiorProjection(model);
    });
  return withGalleryFracture(card, { buildEnabled: (values) => inspectLevel(card, values) });
}
export default cards.map((card) => finishInspection(withLevelDamage(card)));

// Game hosts composing provider draws can install the same bounded service
// buses without a Models screen. The helper never constructs a Babylon scene.
export { wireServiceCircuits } from "./shared/circuits";
