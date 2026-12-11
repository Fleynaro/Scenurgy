import { AssetRegistry } from "@scenurgy/asset-runtime";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/generation";
import { FloorPlacement, linkInteriorChair, linkInteriorTable } from "@scenurgy/interior-pack";
import { WorldJournal } from "@scenurgy/world";
import {
  emptyFloorDraft,
  floorContext,
  installedFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations, FloorCatalog } from "@scenurgy/interior-pack/specialists";
const id = (s: string) => parseDurableId(s, "");
/** Real CPU reference bodies and probes in the test process. Only the browser transport
 * is substituted. No measurement or role interpretation is scripted in this positive path.
 * @param edition - Independent verified installation, defaulting to the player catalog.
 * @param links - Additional executable registrations in the test realm.
 * @returns Live writer, admitted draft envelope and real geometric operations. */
export async function floorFixture(
  edition?: FloorCatalog,
  links: readonly InstalledProvider[] = [],
) {
  const { pin, metadata } = edition ?? (await installedFurnishing());
  const registry = new AssetRegistry(metadata, [
    linkInteriorChair(pin),
    linkInteriorTable(pin),
    ...links,
  ]);
  const genesis = {
    world: id("test:floor"),
    timeline: id("test:original"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(41001),
    catalog: metadata.lock,
  };
  const journal = new WorldJournal(genesis);
  const operations: FloorOperations = {
    propose: (plan, stop) => Promise.resolve(new FloorPlacement().propose(plan, { signal: stop })),
    measure: async ({ type, provider, operation, placement, retained }, stop) => {
      const asset = registry.open(type, provider, floorContext),
        control = { signal: stop };
      const recipe = retained
        ? { kind: "Witness" as const, value: validatePreparedAsset(retained) }
        : await asset.prepare(operation, control);
      if (recipe.kind !== "Witness") throw Error("Missing stock");
      const built = await asset.build(
        { level: 0, prepared: recipe.value, token: operation.token, budget: operation.budget },
        control,
      );
      if (built.kind !== "Witness") throw Error("Missing reference geometry");
      const proof = measureStaticPlacement(
        recipe.value,
        built.value,
        { ...placement, frame: operation.frame, scope: operation.scope },
        control,
      );
      return proof.kind === "Witness"
        ? { kind: "Witness", recipe: recipe.value, placement: proof }
        : proof;
    },
  };
  const base = emptyFloorDraft(genesis);
  return { genesis, base, journal, operations };
}
