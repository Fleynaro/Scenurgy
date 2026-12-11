import type { PlayerCapability, PlayerDraftContext } from "./contract";

interface PlayerRegistration {
  readonly order: number;
  readonly capability: PlayerCapability;
  readonly retained?: () => Promise<readonly PlayerCapability[]>;
}

/** Only trusted client view modules contribute a presentation. A pack can supply rules,
 * providers or a solver without a view. A preset cannot introduce a new capability. */
const views = Object.values(
  import.meta.glob<PlayerRegistration>("./*.player.ts", {
    eager: true,
    import: "registration",
  }),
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
