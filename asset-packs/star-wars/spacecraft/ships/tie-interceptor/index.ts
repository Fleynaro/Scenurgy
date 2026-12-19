import { interceptorInstruments } from "./instruments";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { tieCard } from "../../shared/tie/card";
import { linker } from "../../shared/tie/provider";
import { anchors, construction, type TieKit } from "../../shared/tie/construction";
import { renderTie } from "../../shared/tie/preview";
import { interceptorWing, feet, interceptContacts } from "./arrays";
import {
  decodeInterceptor,
  interceptorDefaults,
  interceptorDesign,
  interceptorFields,
  interceptorProvider,
  type InterceptorControls,
  type InterceptorParameters,
} from "./parameters";
export {
  decodeInterceptor,
  interceptorDefaults,
  interceptorDesign,
  interceptorFields,
  interceptorProvider,
  type InterceptorControls,
  type InterceptorParameters,
} from "./parameters";
/** The TIE/IN is a distinct design with its own codec and wing stations.
 * It does not import or build any classic six-sector panel. */
export const interceptorKit: TieKit<InterceptorParameters> = {
  provider: interceptorProvider,
  design: interceptorDesign,
  name: "TIE Interceptor",
  decode: decodeInterceptor,
  instruments: interceptorInstruments,
  draw(p, l, put) {
    for (const s of [-1, 1]) interceptorWing(p, l, put, s);
  },
  camera: (p) => {
    const k = Math.max(p.height / 5.38, p.span / 7.52, p.chord / 7.65);
    return [-7.35 * k, p.height / 2 + 3.08 * k, 11.85 * k, 0, p.height / 2, 1.21 * k, 0.72];
  },
  feet,
  contacts: interceptContacts,
  extent: (p) => [p.span / 2 + 0.32, p.height, (p.chord * p.taper) / 100 + 0.32],
};
export const linkTieInterceptor = linker(interceptorKit);
export const interceptorConstruction = (patch: Partial<InterceptorControls> = {}) =>
  construction(interceptorKit, decodeInterceptor(patch));
export const interceptorAnchors = (patch: Partial<InterceptorControls> = {}) =>
  anchors(interceptorKit, decodeInterceptor(patch));
/** @param level - 0 near, 1 mid, 2 far. @param patch - Physical edits.
 * @param quality - Optional near cockpit detailing, independent of the material tier. */
export const buildTieInterceptor = (
  level = 0,
  patch: Partial<InterceptorControls> = {},
  quality?: GalleryGeometryQuality,
) => renderTie(interceptorKit, level, decodeInterceptor(patch), quality);
/** @param overrides - Independent physical edits, not a binary style selector. */
const preset = (
  name: string,
  description: string,
  overrides: Partial<InterceptorControls> = {},
  view = "hull",
) => ({
  name,
  description,
  values: { ...interceptorDefaults, ...overrides, lod: "near", view },
});
export const tieInterceptorGallery = tieCard(interceptorKit, {
  id: "tie-interceptor",
  description:
    "TIE/IN: four swept tips, deeply folded arrays, open side notches, a pilot seat and an adjustable dorsal entrance.",
  tags: [
    "Star Wars",
    "TIE Interceptor",
    "TIE/IN",
    "Galactic Empire",
    "Starfighter",
    "Spacecraft",
    "Cockpit",
  ],
  fields: interceptorFields,
  presets: [
    preset("Imperial interceptor", "Blue-grey foil trusses and long forward tips."),
    preset("Deck inspection", "Raised dorsal hatch and short deck rails.", {
      parked: true,
      opening: 104,
      wear: 39,
    }),
    preset("Pilot eye", "The same flight deck as the TIE/ln.", {}, "pilot"),
    preset(
      "Live flight deck",
      "Aircraft-specific live Imperial avionics.",
      { detailedCockpit: true },
      "pilot",
    ),
    preset(
      "Open canopy",
      "A clear approach from above.",
      { hatch: 1, opening: 106, lamp: 65 },
      "hatch",
    ),
    preset("Wide patrol", "Swept trailing panels, wide aperture, charcoal trim.", {
      taper: 61,
      cant: 18,
      shoulder: 0.63,
      notch: 2.11,
      rake: 1.02,
      span: 8.12,
      edgeColor: 0x454853,
      hullColor: 0xc4c6cc,
    }),
  ],
});
