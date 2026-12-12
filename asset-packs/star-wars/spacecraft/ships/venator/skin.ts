import { PaintedHull } from "../../shared/paint";
import type { VenatorParameters } from "./parameters";
export { sample } from "../../shared/paint";
export type { Paint } from "../../shared/paint";

/** Draw with the class-specific dimensions and surface assignments. */
export class Skin extends PaintedHull<VenatorParameters> {}
