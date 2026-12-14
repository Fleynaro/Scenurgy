import type { GenerationPack } from "@scenurgy/generation/installation";

/** Register the same exact catalog with the aggregate World host as with
 * the single-capability Player. No rendering, worker or preset dependency:
 * headless delivery can compute the proposal directly and still performs
 * independent verification under the installed edition before publication. */
export default {
  id: "levels",
  async layouts() {
    const { levelsCapability } = await import("./world/generation");
    return [await levelsCapability()];
  },
} satisfies GenerationPack;
