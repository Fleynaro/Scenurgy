/** Native geometry diagnostics: authored source IDs, linked joints and
 * semantic surface patches. For editing/export tools only. Runtime clients
 * should request Human / Species, never edit a shared atlas in place. */
export {basis,bytes,read} from "./human/atlas";
export {Anatomy,fieldsOf,ancestry} from "./human/anatomy";
export {araDraft} from "./human/surface";
export {partition} from "./human/partition";
export {skin} from "./human/rig";
