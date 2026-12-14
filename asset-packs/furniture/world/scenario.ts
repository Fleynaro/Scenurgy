import { createRigidFixtureScenario } from "@scenurgy/generation/rigid-fixture";
import { key } from "../catalog/stock";
import { furnitureWorldEditions } from "./interactions";
export { dresserWorldInstallation } from "./interactions";

/** Preserve all original receiver coordinates, command names and hashes.
 * The shared verifier handles rigid travel and continuation, not selection. */
function installScenario(edition: (typeof furnitureWorldEditions)[number]) {
  return createRigidFixtureScenario({
    ...edition,
    namespace: "furniture",
    type: key("kind." + edition.id),
    requirement: "joinery",
    bounds: { min: [-4, -1, -4], max: [4, 4, 4] },
  });
}

export type FurnitureWorldScenario = ReturnType<typeof installScenario>;
const [original, ...others] = furnitureWorldEditions;
const retained = installScenario(original);
export const furnitureWorldScenarios: readonly FurnitureWorldScenario[] = Object.freeze([
  retained,
  ...others.map(installScenario),
]);

// Keep historical exports for callers and saves using the original Dresser.
export const {
  scenario: dresserScenario,
  authority: dresserWorldAuthority,
  draft: dresserWorldDraft,
  demand: readDresserWorldDemand,
  capability: dresserWorldCapability,
  restore: restoreDresserWorld,
} = retained;
