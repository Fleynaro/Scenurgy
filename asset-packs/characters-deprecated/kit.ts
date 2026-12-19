// Portable Scenurgy articulation, surface and trim operations. Nothing in
// this boundary depends on the Studio reference triangles or their IDs.
export { Face, type Side, type Level, ramp } from "./human/head/frame";
export { smooth, along, prefix, mix } from "./human/body/frame";
export { expressions } from "./human/head/expression";
export { facePaint, type BrushCorner } from "./human/head/paint";
export { hairstyle } from "./human/head/hair";
export { facialHair } from "./human/head/beard";
export { cheekFur, whiskers } from "./human/head/coat";
export { motion, faceChannels } from "./human/motion";
export { construction } from "./human/construction";
export { crown } from "./species/crown";
export { claw } from "./species/body-growth";
export { speciesBody, bodyPigment } from "./species/body";
export { speciesStock } from "./species/vocabulary";
export { appearanceTarget } from "./equipment/target";
export { bindBody } from "./equipment/coverage";
