import { common, controls, color, type Numeric } from "../../../shared/deck-vehicle/controls";
/** The published dimensions constrain the default external length and
 * height only. All proportions inside that envelope and span are art
 * direction observations. The inspector accepts independent assignments. */
const ranges = {
  ...common,
  shellTint: color("Outer lacquer", 0x513617),
  trimTint: color("Enamel inlays", 0x352417),
  jointTint: color("Ovoid shell", 0x242028),
  strutTint: color("Connector alloy", 0x66533c),
  lightTint: color("Lens tint", 0xff3024),
  markings: [0, 5, 1, 0, "Vane pennants", "Coatings"],
  legSpread: [16, 31, 1, 22, "Leg splay from vertical (°)", "Stance"],
  neckLift: [0.41, 0.59, 0.01, 0.52, "Head rise / height", "Stance"],
  headNod: [4, 24, 1, 16, "Standing head pitch (°)", "Stance"],
  length: [5.8, 8.6, 0.01, 6.96, "Wing length (m)", "Size"],
  span: [4.9, 7.6, 0.01, 5.75, "Outside span (m)", "Size"],
  height: [1.62, 2.45, 0.01, 1.86, "Parked height (m)", "Size"],
  depth: [0.72, 1.22, 0.01, 1, "Centre chord ×", "Airfoil"],
  sweep: [-0.28, 0.39, 0.01, 0.06, "Tip sweep (m)", "Airfoil"],
  camber: [0.64, 1.2, 0.01, 0.78, "Cross-body camber ×", "Airfoil"],
  breast: [0.6, 1.3, 0.01, 0.79, "Lower fairing ×", "Airfoil"],
  bodyStripe: [0.16, 0.58, 0.01, 0.4, "Dark centre fraction", "Airfoil"],
  lobeWidth: [0.62, 1.16, 0.01, 0.88, "Lobe width (m)", "Split wings"],
  cleft: [0.12, 0.45, 0.01, 0.32, "Inner gap / height", "Split wings"],
  fullness: [0.57, 1.45, 0.01, 0.71, "Tip taper exponent", "Split wings"],
  crown: [0.38, 0.93, 0.01, 0.75, "Lobe rounding", "Split wings"],
  taper: [0.42, 0.87, 0.01, 0.82, "Lobe tip to root depth", "Split wings"],
  lip: [0.08, 0.29, 0.01, 0.14, "Rim band fraction", "Split wings"],
  stripe: [0.41, 0.8, 0.01, 0.61, "Fore band position", "Split wings"],
  aftStripe: [0.29, 0.83, 0.01, 0.46, "Aft band position", "Split wings"],
  ventCount: [0, 9, 1, 5, "Joint grille blades", "Split wings"],
  headWidth: [0.62, 1.12, 0.01, 0.92, "Ovoid width (m)", "Ovoid"],
  headLength: [1.6, 2.89, 0.01, 2.36, "Ovoid length (m)", "Ovoid"],
  headShift: [-0.52, 0.32, 0.01, -0.31, "Head centre Z (m)", "Ovoid"],
  headTaper: [0.02, 0.53, 0.01, 0.26, "Rear taper", "Ovoid"],
  eyeSpacing: [0.12, 0.56, 0.01, 0.24, "Lens separation fraction", "Ovoid"],
  eyeWidth: [0.5, 1.48, 0.01, 1.14, "Lens breadth ×", "Ovoid"],
  eyeRun: [0.48, 1.16, 0.01, 1.11, "Lens sweep ×", "Ovoid"],
} as const;
export type VultureDroidControls = Numeric<typeof ranges>;
export const droidControls = controls(ranges);
export const decodeVultureDroid = droidControls.decode;
export const vultureDroidDefaults = droidControls.defaults;
