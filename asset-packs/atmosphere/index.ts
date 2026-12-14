import { SkyBuilder } from "./sky";

export { SkyBuilder } from "./sky";
export { skyRanges, cloudTypes } from "./sky/parameters";
export type { Atmosphere } from "./sky/parameters";
export type { SkyFrame } from "./sky/transport";
export { cloudLayers, observerVisibility } from "./sky/layers";

/** Trusted projection entry point. Importers supply the time, never a scene ID. */
export const daylight = new SkyBuilder();

export { reflectedSky } from "./canopy/water";
export { directBeam } from "./canopy/beams";
export type { DeckFrame } from "./canopy/beams";
export { CanopyBuilder } from "./canopy";
export type { Canopy } from "./canopy";
