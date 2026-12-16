import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import historic, { charactersManifest as previous } from "@scenurgy/characters-deprecated-pack/editions";

/** Keep one worker namespace, preserving every historical digest and linker.
 * New body topology and its bind frame must never be replayed under a 1.4 pin. */
export const charactersManifest = { ...previous, version: "1.5.0" } as const;
export default {
  current: {
    manifest: charactersManifest,
    link: async (pin) => {
      const { linkHuman, linkSpecies } = await import("./index");
      return [linkHuman(pin), linkSpecies(pin)];
    },
  },
  retained: [historic.current, ...historic.retained],
} satisfies AssetProviderPack;
