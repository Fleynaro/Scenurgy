import { choice, range } from "./fields";

/** Information attachments are independent of the body style. Zero reuses
 * the shared route number so front and side displays can stay in sync. */
export const infoGroups = {
  "Passenger information": {
    sideSign: choice("Side route display", "none", "curb", "driver", "both"),
    sideRoute: range(
      "Side route override",
      0,
      0,
      999,
      1,
      "",
      "Zero follows the front route number",
    ),
    sideSignSize: range("Side display size", 60),
    stopRequest: choice("Stop request indicator", "off", "ready", "requested"),
    accessDecal: choice("Wheelchair pictogram", "none", "front", "middle", "rear", "all"),
  },
  Advertising: {
    advert: choice("Campaign", "none", "coast", "city", "alpine"),
    advertSide: choice("Poster side", "both", "curb", "driver"),
    advertWidth: range("Poster span", 74),
    advertPosition: range(
      "Poster position",
      50,
      0,
      100,
      1,
      "%",
      "Rear to front within the longest free header",
    ),
    advertFinish: choice("Poster palette", "contrast", "light", "dark"),
  },
} as const;

/** Conditions only affect editor visibility, never plate placement. */
const adverts = [{ advert: ["coast", "city", "alpine"] }] as const;
const displays = [{ sideSign: ["curb", "driver", "both"] }] as const;
export const infoWhen = {
  sideRoute: displays,
  sideSignSize: displays,
  advertSide: adverts,
  advertWidth: adverts,
  advertPosition: adverts,
  advertFinish: adverts,
} as const;

/** Explicit sign, substrate and foreground roles share the bus swatches. */
export const infoTypes = [
  "RouteDisplay",
  "RouteNumber",
  "StopIndicator",
  "SignLegend",
  "AccessDecal",
  "WheelchairSymbol",
  "Advertisement",
  "AdvertIllustration",
  "AdvertSlogan",
] as const;
