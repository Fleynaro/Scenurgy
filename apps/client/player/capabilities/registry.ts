import { furnishing, retainedFloorRecipients } from "./furnishing";
import { elevation } from "./elevation";
import { subtractiveGround } from "./subtractive-ground";
import { site } from "./site";
import type { PlayerCapability, PlayerDraftContext } from "./contract";

/** The shipped host supplies this finite installation list. A URL, archived provider name,
 * preset or editable JSON can never inject a script or select a different writer. */
export const playerCapabilities: readonly PlayerCapability[] = Object.freeze([
  elevation,
  subtractiveGround,
  furnishing,
  site,
]);

/** @param lock - Final lock from a hash-checked bookmark, used for discovery only.
 * @param context - Independently checked root identity and canonical seed.
 * @param installed - Trusted local capability table, never supplied by an archive.
 * @returns The one installed genesis for this lock; ambiguous or unknown cannot restore. */
export async function resolvePlayerCatalog(
  lock: string,
  context: PlayerDraftContext,
  installed?: readonly PlayerCapability[],
) {
  const recipients = installed ?? [...playerCapabilities, ...(await retainedFloorRecipients())];
  const matches = (
    await Promise.all(
      recipients.map(async (capability) => ({
        capability,
        genesis: await capability.genesis(context),
      })),
    )
  ).filter((candidate) => candidate.genesis.catalog === lock);
  if (matches.length !== 1 || !matches[0])
    throw Error("Saved World catalog unavailable or ambiguous");
  return matches[0];
}
