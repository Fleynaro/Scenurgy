import type { Aircraft } from "../mesh";
import { wings } from "./wings";
import { tail } from "./tail";

export { types } from "./controls";

/** @param a - Job-local aircraft plan, extended in stable structural order.
 * Neither the wing nor the tail depends on the requested render level. */
export function assemble(a: Aircraft) {
  wings(a);
  tail(a);
}
