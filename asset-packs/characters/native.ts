/** Native geometry diagnostics: authored source IDs, linked joints and
 * semantic surface patches. For editing/export tools only. Runtime clients
 * should request Human / Species, never edit a shared atlas in place. */
export {basis,bytes,read} from "./human/atlas";
export {Anatomy,fieldsOf,ancestry} from "./human/anatomy";
export {araDraft} from "./human/surface";
export {partition} from "./human/partition";
export {skin} from "./human/rig";

/** The joint hierarchy installed by the current Ara body, without registering
 * body geometry, wardrobe or clips. Local characters can transfer their own
 * measured bind pivots onto this exact native palette. */
export { neutralHumanoidJoints } from "./human/neutral-rig";
