import { briefing, escape, relay, stairs } from "../passages/controls";
import { card } from "../passages/gallery";
import { buildVenatorBriefingRoom } from "./briefing";
import { buildVenatorRelayHall } from "./relay-hall";
import { buildVenatorEscapeGallery } from "./escape-gallery";
import { buildVenatorCompanionway } from "./companionway";
export {
  buildVenatorBriefingRoom,
  buildVenatorCompanionway,
  buildVenatorEscapeGallery,
  buildVenatorRelayHall,
};
export { briefing, escape, relay, stairs };
export const venatorRoomCards = [
  card(
    "briefing",
    "Briefing Room",
    "A central table and fitted seats between a real window wall and a display bank.",
    new URL("./briefing/preview.jpg", import.meta.url).href,
    briefing,
    buildVenatorBriefingRoom,
    [
      ["Watch conference", "Three windows and six fitted seats.", {}],
      [
        "Closed briefing",
        "Unbroken wall, tall ceiling, larger table.",
        { displayGlass: false, table: 6.8, seats: 5, height: 7.8 },
      ],
    ],
  ),
  card(
    "relay-hall",
    "Shipboard Relay Hall",
    "An annular pedestal, tiered data trunk and vertical light banks.",
    new URL("./relay-hall/preview.jpg", import.meta.url).href,
    relay,
    buildVenatorRelayHall,
    [
      ["Main relay", "Blue bands and white signal banks.", {}],
      [
        "Auxiliary relay",
        "Compact trunk with three exposed induction bands.",
        { tiers: 3, radius: 0.88, ribs: 11, lamp: 0xf4d8b2 },
      ],
    ],
  ),
  card(
    "escape-gallery",
    "Escape Pod Gallery",
    "An arched evacuation corridor with sealed hatch pairs, clear approach and fender guards.",
    new URL("./escape-gallery/preview.jpg", import.meta.url).href,
    escape,
    buildVenatorEscapeGallery,
    [
      ["Evacuation deck", "Six sealed circular hatch collars.", {}],
      [
        "Long evacuation deck",
        "Eight collars and orange safety strips.",
        { berths: 4, length: 25, lamp: 0xffa949 },
      ],
    ],
  ),
  card(
    "companionway",
    "Crew Companionway",
    "Lit stair risers lead to a guarded upper service landing.",
    new URL("./companionway/preview.jpg", import.meta.url).href,
    stairs,
    buildVenatorCompanionway,
    [
      ["Upper station", "Two parallel stair lights between paired stanchions.", {}],
      [
        "Short flight",
        "Compact rise with a broad approach.",
        { rise: 1.4, treads: 13, spread: 4.6, length: 14 },
      ],
    ],
  ),
];
