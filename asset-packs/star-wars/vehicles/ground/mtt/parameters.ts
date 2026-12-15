import { common, controls, color, type Numeric } from "../../../shared/deck-vehicle/controls";
/** World scale and proportions are deliberately separate. A smaller hangar
 * can request a scale factor without corrupting either canonical dimension. */
// Keep the previous complete 41-field file schema readable. Only these
// independent additions may be supplied when importing an older recipe.
export const sternFields = {
  rimTint: color("Rear rim and post caps", 0x69777e),
  spineRise: [0.66, 1.36, 0.01, 1.04, "Spine roof bevel rise (m)", "Flanks"],
  spineVents: [0, 7, 1, 4, "Roof vents per row", "Flanks"],
  sternRake: [0.12, 0.38, 0.01, 0.29, "Rear rake (forward m / vertical m)", "Stern"],
  grateWidth: [3.34, 5.12, 0.01, 4.38, "Clear grille width (m)", "Stern"],
  grateInset: [0.14, 0.49, 0.01, 0.27, "Grille recess along Z (m)", "Stern"],
  grateBars: [6, 31, 1, 23, "Vertical grate ribs", "Stern"],
  crestTail: [0, 4.8, 0.01, 4.4, "Rear cap overhang (m)", "Bridge"],
} as const;
/** Additional shape controls have explicit migration defaults for both historical recipes. */
export const drawingFields = {
  riseRatio: [0.86, 1.36, 0.001, 1, "Vertical drawing scale ×", "Size"],
  rackTravel: [1.8, 4.1, 0.01, 3.72, "Loading platform stroke (m)", "Front"],
  panelCount: [3, 9, 1, 6, "Longitudinal armour courses", "Flanks"],
} as const;
const ranges = {
  ...common,
  shellTint: color("Transport plating", 0x593a2c),
  trimTint: color("Service strips", 0x412921),
  jointTint: color("Reveals", 0x261e20),
  strutTint: color("Panel edges", 0x795b46),
  lightTint: color("Side lights", 0xa9221c),
  glow: [0, 3, 0.05, 0.05, "Indicator intensity", "Coatings"],
  length: [24, 42, 0.01, 35.94, "Overall length (m)", "Size"],
  beam: [11, 19, 0.01, 14.4, "Overall breadth (m)", "Size"],
  crestHeight: [1.25, 3.42, 0.01, 2.24, "Dorsal cap rise (m)", "Bridge"],
  crestWidth: [4.2, 6.12, 0.01, 5.46, "Dorsal cap width (m)", "Bridge"],
  crestFore: [9.2, 11.6, 0.01, 10.8, "Dorsal cap front Z (m)", "Bridge"],
  crestAft: [1.2, 3.56, 0.01, 1.91, "Dorsal cap rear Z (m)", "Bridge"],
  crestRound: [0.48, 1, 0.01, 0.8, "Dorsal cap rounding", "Bridge"],
  visorHeight: [0.17, 0.49, 0.01, 0.29, "Brow glass height (m)", "Bridge"],
  seamWidth: [0.6, 1.68, 0.01, 1.14, "Band width (m)", "Service"],
  seamZ: [3.7, 6.2, 0.01, 4.76, "Band centre Z (m)", "Service"],
  sideRows: [1, 5, 1, 4, "Service recess rows", "Service"],
  sideColumns: [1, 5, 1, 3, "Service recess columns", "Service"],
  sensorCount: [1, 6, 1, 4, "Upper porthole count", "Service"],
  lightCount: [0, 3, 1, 2, "Light panes per side", "Service"],
  lidWidth: [3.1, 4.81, 0.01, 4.02, "Hatch width (m)", "Front"],
  lidRound: [0.24, 0.92, 0.01, 0.66, "Hatch rounding", "Front"],
  lidBevel: [0.08, 0.5, 0.01, 0.18, "Hatch edge relief (m)", "Front"],
  lidInset: [0.22, 0.78, 0.01, 0.41, "Inlay width fraction", "Front"],
  cheekRadius: [0.89, 1.41, 0.01, 1.18, "Cheek radius (m)", "Front"],
  cheekGap: [2.64, 3.79, 0.01, 3.14, "Cheek centre X (m)", "Front"],
  cheekHeight: [3.5, 5.63, 0.01, 4.64, "Cheek root height (m)", "Front"],
  cheekGrille: [0, 11, 1, 7, "Cheek vent blades", "Front"],
  skirtRise: [3.51, 4.95, 0.01, 4.17, "Side skirt crest (m)", "Flanks"],
  skirtEnd: [-0.81, 2.75, 0.01, 0.48, "Skirt leading edge Z (m)", "Flanks"],
  skirtSplay: [0.38, 1, 0.01, 0.81, "Flare width fraction", "Flanks"],
  recessHeight: [0.32, 0.71, 0.01, 0.48, "Rear grille height (m)", "Flanks"],
  grilleCount: [2, 13, 1, 8, "Rear grille cells", "Flanks"],
  ...sternFields,
  ...drawingFields,
} as const;
export type MttControls = Numeric<typeof ranges>;
export const mttControls = controls(ranges);
export const decodeMtt = mttControls.decode;
export const mttDefaults = mttControls.defaults;
