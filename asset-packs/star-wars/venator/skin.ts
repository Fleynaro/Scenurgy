import { PaintedHull } from "../paint";
import type { VenatorParameters } from "./parameters";
export { sample } from "../paint";
export type { Paint } from "../paint";

/** Draw with the class-specific dimensions and surface assignments. */
export class Skin extends PaintedHull<VenatorParameters> {}
