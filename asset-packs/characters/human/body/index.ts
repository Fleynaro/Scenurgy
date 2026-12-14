import type { Draft } from "../mesh";
import type { Human } from "../parameters";
import { frame, joints } from "./frame";
import { trunk } from "./trunk";
import { arms } from "./arms";
import { legs } from "./legs";
import { feet } from "./feet";

/** @param d - Fresh provider inventory, before facial construction.
 * @param p - Validated recipe. Declare joints and the visible body surfaces.
 * Geometry is deferred to the caller's requested level and material streams. */
export function body(d: Draft, p: Human): void {
  const r = frame(p, d.legacyRig);
  joints(d, r);
  trunk(d, r);
  for (const side of [1, -1] as const) {
    arms(d, r, side);
    legs(d, r, side);
    feet(d, r, side);
  }
}
