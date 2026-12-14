import type { AssetProviderPack, MotionProvider } from "@scenurgy/asset-sdk";

/** A locally installed source of independent asset or motion operations.
 * The caller chooses the trusted module set; a stored name never becomes an import. */
export interface AssetPackRegistration {
  readonly id: string;
  readonly assets?: () => Promise<AssetProviderPack>;
  readonly motions?: () => Promise<readonly MotionProvider[]>;
}

/** Validate immutable names before triggering any loader; keep import order
 * out of provider selection. Modules expose no authoring or World authority. */
export function installAssetPacks(input: readonly AssetPackRegistration[]) {
  const sorted = input
    .map((pack) => Object.freeze({ ...pack }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (sorted.some((pack, index) => !pack.id || sorted[index - 1]?.id === pack.id))
    throw Error("Empty or duplicate asset pack");

  return Object.freeze({
    async assets(): Promise<readonly AssetProviderPack[]> {
      const lists = await Promise.all(sorted.map((pack) => pack.assets?.()));
      return Object.freeze(lists.filter((list): list is AssetProviderPack => list !== undefined));
    },

    async motions(): Promise<readonly MotionProvider[]> {
      const lists = await Promise.all(
        sorted.map(async (pack) => {
          const providers = (await pack.motions?.()) ?? [];
          const prefix = pack.id + ":";
          for (const provider of providers)
            if (
              !provider.id.startsWith(prefix) ||
              provider.id.length <= prefix.length ||
              !provider.version
            )
              throw Error("Invalid motion provider " + provider.id);
          return providers;
        }),
      );
      const providers = lists.flat();
      if (new Set(providers.map((provider) => provider.id)).size !== providers.length)
        throw Error("Ambiguous motion provider");
      return Object.freeze(providers);
    },
  });
}
