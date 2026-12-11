import { describe } from "vitest";
import { terrainGeneration, terrainGenerationDraft } from "../../../apps/client/terrain/generation/terrain-generation";
import { installedTerrain } from "../../../apps/client/terrain/generation/terrain-design";
import { staticPublicationCases } from "./publication-fence-fixture";

// Exercise the same final-certificate boundary on the existing one-role entry, without the
// newer multi-role design installed: historical terrain publication must remain independent.
describe("World.Generate bounded terrain edition: publication and replay", () => {
  staticPublicationCases({
    catalog: async () => (await installedTerrain()).catalog,
    draft: terrainGenerationDraft,
    open: terrainGeneration,
    seed: 41017,
    roles: 1,
  });
});
