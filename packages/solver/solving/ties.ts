import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR } from "@scenurgy/contracts";
import type { Assignment } from "../evaluation/domain";

const encoder = new TextEncoder();

/**
 * Continue a 32-bit byte fold. Math.imul keeps the low word of the product
 * exactly, so browsers and workers agree even when the full product would
 * exceed the integer precision of binary64.
 *
 * @param state - Unsigned accumulator from the preceding input bytes.
 * @param bytes - Canonical UTF-8 bytes to incorporate.
 * @returns Updated accumulator modulo 2^32.
 */
export function fold(state: number, bytes: Uint8Array): number {
  for (const byte of bytes) state = Math.imul(state ^ byte, 0x01000193);
  return state >>> 0;
}

/**
 * Choose between equally scored complete assignments with a reproducible
 * ordering keyed by the immutable seed and logical scope. Session, retry,
 * request and worker IDs would make an otherwise identical solve drift.
 *
 * The pinned byte fold and final bit mixer are synchronous so a tie requires
 * no worker suspension. A 32-bit collision is resolved by canonical identity.
 * The key orders candidates only; it carries no evidentiary or security role.
 *
 * @param ir - Admitted request containing the semantic scope and effective World seed.
 * @returns Pure ascending rank key function for complete assignments.
 */
export function makeRoleTieKey(ir: GenerationIR): (assignment: Assignment) => string {
  const prefix = canonicalJson([
    "scenurgy.solver.role-tie.v1",
    ir.effectiveSeed,
    ir.catalog,
    ir.context,
    ir.scope,
  ]);
  const state = fold(0x811c9dc5, encoder.encode(prefix));
  return assignment => {
    const identity = canonicalJson(assignment);
    let draw = fold(state, encoder.encode(identity));
    // Mix high and low bits after folding. Similar role IDs often share a
    // long prefix. Leaving the raw low bits as ranks correlates those IDs.
    draw = Math.imul(draw ^ (draw >>> 16), 0x85ebca6b);
    draw = Math.imul(draw ^ (draw >>> 13), 0xc2b2ae35);
    draw = (draw ^ (draw >>> 16)) >>> 0;
    return draw.toString(16).padStart(8, "0") + identity;
  };
}
