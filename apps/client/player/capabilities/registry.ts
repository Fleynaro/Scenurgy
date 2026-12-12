import type {
  PlayerCapability,
  PlayerDraftContext,
  PlayerRegistration,
} from "@scenurgy/player-sdk";

/** Built-in and pack-owned presentation entries are pinned by the client build.
 * A command, preset or archive can only select among the resulting local capabilities. */
const views = Object.values(
  import.meta.glob<PlayerRegistration>(
    ["./*.player.ts", "../../../../asset-packs/*/player/*.player.ts"],
    {
      eager: true,
      import: "registration",
    },
  ),
).sort(
  (a, b) =>
    a.order - b.order ||
    (a.capability.id < b.capability.id ? -1 : a.capability.id > b.capability.id ? 1 : 0),
);
export const playerCapabilities = Object.freeze(views.map((v) => v.capability));
if (new Set(playerCapabilities.map((c) => c.id)).size !== views.length)
  throw Error("Ambiguous player capability");

/** @param lock - Final lock from a hash-checked bookmark, used for discovery only.
 * @param context - Independently checked root identity and canonical seed.
 * @param installed - Trusted local capability table, never supplied by an archive.
 * @returns The one installed genesis for this lock; ambiguous or unknown cannot restore. */
export async function resolvePlayerCatalog(
  lock: string,
  context: PlayerDraftContext,
  installed?: readonly PlayerCapability[],
) {
  const recipients = installed ?? [
    ...playerCapabilities,
    ...(await Promise.all(views.map((v) => v.retained?.() ?? []))).flat(),
  ];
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
