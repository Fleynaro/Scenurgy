import { choice, range, toggle } from "../fields";

/** Independent, admitted roof settings. All strengths are dimensionless. The profile
 * builder interprets them in the actual available span, including on curved walls. */
export const roofControls = {
  /** Auto resolves only the silhouette. A pinned section can still inherit style details. */
  roof: choice(
    "Roof section",
    "auto",
    "flat",
    "gable",
    "shed",
    "folded",
    "sawtooth",
    "monitor",
    "barrel",
    "butterfly",
    "dome",
    "cone",
  ),
  /** A quarter turn runs ridge lines across the street elevation. */
  transverseRoof: toggle("Turn ridge across the frontage", false),
  /** Rise increases with clear span, with lower ratios for single-pitch sheds. */
  pitch: range("Roof rise", 0.48),
  /** Count of full repeats on north-light, folded or flat strip roofs. */
  roofBays: range("Repeated roof bays", 4, 1, 8, 1),
  /** True normal projection beyond the OUTSIDE of the wall. Adjacent halls have
   * at least 3 m of air between walls, leaving 0.5 m clear at maximum projection. */
  overhang: range("Eave projection", 0.48, 0, 1.25, 0.01, "m"),
  /** Fractional control of the roof-light width. Zero closes the whole opening. */
  skylights: range("Skylight width", 0.48),
  /** Above the deck on flat roofs only. Zero leaves an exposed metal fascia. */
  parapet: range("Flat roof parapet", 0.45),
  /** Standing seam and roof-light bar density. Zero keeps the primary flashings. */
  roofSeams: range("Standing seams", 0.6),
  /** Number and height of fixed passive vent cowls. No moving equipment. */
  roofVents: range("Vent cowls", 0.36),
  /** Exposed cross frames in inhabited volumes and radial ribs under round covers. */
  trusses: range("Roof framing", 0.65),
};
