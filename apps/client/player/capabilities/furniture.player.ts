import {
  canonicalJson,
  ContractFault,
  GenerationGateway,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis, requireField } from "@scenurgy/player-sdk";
import type {
  PlayerCapability,
  PlayerDraftContext,
  PlayerParameter,
  PlayerRegistration,
} from "@scenurgy/player-sdk";
import type * as Furniture from "@scenurgy/furniture-pack/world/scenario";

// Keep menu discovery inert. This projection's authority is the pack's opt-in
// installation, not a Gallery builder, preset ID or the origin of a saved JSON.
export interface FurnitureScenario {
  installation: typeof Furniture.dresserWorldInstallation;
  authority: typeof Furniture.dresserWorldAuthority;
  draft: typeof Furniture.dresserWorldDraft;
  capability: typeof Furniture.dresserWorldCapability;
  demand: typeof Furniture.readDresserWorldDemand;
  restore: typeof Furniture.restoreDresserWorld;
}

interface FurnitureForm {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly PlayerParameter[];
}

/** Numeric controls author only the physical facts selected here. All other
 * admitted parameters are sealed by the same provider that will rebuild them.
 * @param form - Eager, presentation-only schema.
 * @param load - Deferred exact host installation. */
function furniturePlayer(
  form: FurnitureForm,
  load: () => Promise<FurnitureScenario>,
): PlayerCapability {
  async function genesis(context: PlayerDraftContext) {
    const installed = await (await load()).installation();
    return playerGenesis(context, installed.metadata.lock);
  }
  async function admission(context: PlayerDraftContext) {
    const kit = await load();
    const { metadata } = await kit.installation();
    return { metadata, authority: kit.authority(playerGenesis(context, metadata.lock)) };
  }
  async function review(context: PlayerDraftContext, command: string) {
    const kit = await load();
    const install = await kit.installation();
    const head = playerGenesis(context, install.metadata.lock);
    const checked = await new GenerationGateway(install.metadata, kit.authority(head)).admit(
      command,
    );
    if (checked.kind === "Admitted") {
      const requested = kit.demand(checked.ir, head);
      if (requested && canonicalJson(install.parameterize(requested)) === canonicalJson(requested))
        return { ...context, command, hash: checked.hash, ir: checked.ir };
    }
    throw new ContractFault("InvalidRequirement", "/constraints", "Unsupported furniture joinery");
  }
  return {
    id: "furniture-" + form.id,
    title: form.label + " with interactions",
    parameters: form.fields,
    checkpointContinuation: true,
    requirementsHint:
      "Build one piece, then move its parts independently. Save a checkpoint to keep the pose.",
    cameraHint: "Drag to orbit and scroll to zoom. This inspection has no walking surface.",
    viewportLabel: "Interactive furniture",
    admission,
    genesis,
    review,
    async author(seed, suffix, fields) {
      const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
      const kit = await load();
      const edits = Object.fromEntries(
        form.fields.map(({ id }) => {
          const text = requireField(fields, id).trim();
          if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(text) || !Number.isFinite(Number(text)))
            throw new ContractFault(
              "InvalidRequirement",
              "/" + id,
              "Expected a finite decimal value",
            );
          return [id, Number(text)] as const;
        }),
      );
      const draft = await kit.draft(await genesis(context), edits, new AbortController().signal);
      return review(context, canonicalJson(draft));
    },
    async open(source, controls, telemetry, signal) {
      signal.throwIfAborted();
      const [{ openFurniture }, kit] = await Promise.all([import("./furniture/session"), load()]);
      return openFurniture(kit, source, controls, telemetry, signal);
    },
  };
}

export const registration: PlayerRegistration = {
  order: 67,
  capability: furniturePlayer(
    {
      id: "dresser",
      label: "Dresser",
      fields: [
        {
          id: "rows",
          label: "Drawer tiers",
          initial: "4",
          choices: ["2", "3", "4", "5", "6", "7"],
        },
        { id: "split", label: "Small top drawers", initial: "2", choices: ["1", "2", "3", "4"] },
        { id: "columns", label: "Lower columns", initial: "1", choices: ["1", "2"] },
        { id: "open", label: "Upper-left drawer travel (0–0.7)", initial: "0.23" },
      ],
    },
    async () => {
      const pack = await import("@scenurgy/furniture-pack/world/scenario");
      return {
        installation: pack.dresserWorldInstallation,
        authority: pack.dresserWorldAuthority,
        draft: pack.dresserWorldDraft,
        demand: pack.readDresserWorldDemand,
        capability: pack.dresserWorldCapability,
        restore: pack.restoreDresserWorld,
      };
    },
  ),
};
