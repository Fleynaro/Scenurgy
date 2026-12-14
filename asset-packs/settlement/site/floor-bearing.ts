/** Exact opt-in observation grammar. Historical service contacts use their original reader. */
export const nativeFloorBearing = "native-floor/v1";

/** @param contact - Native contact membership from the same owned mesh face, not its label or paint.
 * @returns A positive/negative observation, or Unknown when that stream is unavailable.
 * A transparent structural floor can support a body; visibility is an independent demand. */
export function siteFloorContact(
  contact: boolean | undefined,
): "Bearing" | "IncompleteContext" | "RejectedAssignment" {
  if (contact === true) return "Bearing";
  return contact === false ? "RejectedAssignment" : "IncompleteContext";
}

/** A hard prerequisite failed for a fixed supplier tuple, not a global claim about the World. */
export class SiteFloorBearingFailure extends Error {
  /** @param reason - Native support absent or explicitly unavailable. */
  constructor(readonly reason: Exclude<ReturnType<typeof siteFloorContact>, "Bearing">) {
    super(reason);
  }
}
