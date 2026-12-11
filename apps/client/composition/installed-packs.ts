import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";

/** Only checked-in composition roots participate. Neither JSON, prompts nor archive locks
 * can add modules to this set or choose a URL. Imports inside each manifest stay lazy. */
export const installation = installGenerationPacks(
  Object.values(
    import.meta.glob<GenerationPack>("../../../asset-packs/*/manifest.ts", {
      import: "default",
      eager: true,
    }),
  ),
);
export const installedPackModules = installation.packs;
