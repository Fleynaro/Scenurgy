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

// A local tool is not a second menu type, a request-defined label, or a
// substitute historical deployment. Resolve its declared catalog only; the
// recipient's independently computed grant below remains the final check.
const toolsByLock = new Map<string, PlayerCapability>();
for (const { capability, tools } of views) {
  if (!tools) continue;
  const labels = new Set([tools.primary]);
  for (const tool of tools.alternatives) {
    if (
      tool.capability.id !== capability.id ||
      !tool.label.trim() ||
      labels.has(tool.label) ||
      !/^[a-f0-9]{64}$/u.test(tool.catalog) ||
      toolsByLock.has(tool.catalog)
    )
      throw Error("Ambiguous player tool");
    labels.add(tool.label);
    toolsByLock.set(tool.catalog, tool.capability);
  }
}

/** @param selected - Exact installed author, never an ID from user input.
 * @returns Its sibling controls, or none for a retained-only recipient.
 * Matching the string ID would allow old forms to acquire a new contract. */
export function authoringTools(selected: PlayerCapability) {
  const view = views.find(
    (v) =>
      v.capability === selected || v.tools?.alternatives.some((a) => a.capability === selected),
  );
  if (!view?.tools) return;
  return [{ label: view.tools.primary, capability: view.capability }, ...view.tools.alternatives];
}

/** @param selected - Exact basic recipient currently selected by the player.
 * @returns One form per world type, replacing rather than merging a grammar
 * only after explicit tool selection. A linked author cannot inject commands
 * into the generator of an unrelated fresh prompt. */
export function promptCapabilities(selected: PlayerCapability): readonly PlayerCapability[] {
  if (playerCapabilities.includes(selected)) return playerCapabilities;
  if (!authoringTools(selected)) throw Error("Unregistered prompt tool");
  return playerCapabilities.map((c) => (c.id === selected.id ? selected : c));
}

/** @param lock - Final lock from a hash-checked bookmark, used for discovery only.
 * @param context - Independently checked root identity and canonical seed.
 * @param installed - Trusted local capability table, never supplied by an archive.
 * @returns The one installed genesis for this lock; ambiguous or unknown cannot restore. */
export async function resolvePlayerCatalog(
  lock: string,
  context: PlayerDraftContext,
  installed?: readonly PlayerCapability[],
) {
  const selected = toolsByLock.get(lock);
  const recipients = installed ?? [
    ...playerCapabilities,
    // The optional native reader is a distinct grant. Visiting an ordinary
    // installation must not even initialize that specialist, and an archive
    // cannot substitute a label or module path for the exact deployed lock.
    ...(selected ? [selected] : []),
    ...(await Promise.all(views.map((v) => v.retained?.(lock) ?? []))).flat(),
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
