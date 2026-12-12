export { foundation } from "./catalog";
import { HumanMotionBuilder } from "./synthesis/builder";
import { presets } from "./catalog";
export { HumanMotionBuilder, presets };
export { decodeMotion } from "./synthesis/admission";
/** The installed edition. All mutable state belongs to a compiled program. */
export const humanMotion = new HumanMotionBuilder(presets);
