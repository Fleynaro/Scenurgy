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
  PlayerRegistration,
} from "@scenurgy/player-sdk";
import { editableLayout, layoutField } from "./cosmos/form";

/** @param context - Host-issued seed and root, never selected by the layout.
 * @returns The exact pinned Cosmos installation. Cold discovery needs no renderer. */
async function genesis(context: PlayerDraftContext) {
  const { cosmosWorld } = await import("@scenurgy/cosmos-pack/world/input");
  return playerGenesis(context, (await cosmosWorld()).metadata.lock);
}

/** @param context - Retained host address. @returns Read-only editing grant. */
async function admission(context: PlayerDraftContext) {
  const { cosmosAuthority, cosmosWorld } = await import("@scenurgy/cosmos-pack/world/input");
  const { metadata } = await cosmosWorld();
  return { metadata, authority: cosmosAuthority(playerGenesis(context, metadata.lock)) };
}

/** @param context - Fresh root issued by the player.
 * @param command - Exact authored or imported wire bytes.
 * @returns An admitted request or refusal, never a partially interpreted command. */
async function review(context: PlayerDraftContext, command: string) {
  const { readCosmosLayout } = await import("@scenurgy/cosmos-pack/world/input");
  const { metadata, authority } = await admission(context);
  const result = await new GenerationGateway(metadata, authority).admit(command);
  if (result.kind !== "Admitted" || !readCosmosLayout(result.ir))
    throw new ContractFault("InvalidRequirement", "/constraints", "Unsupported space arrangement");
  return { ...context, command, hash: result.hash, ir: result.ir };
}

/** One recipient for all arrangements. Its preview settings cannot write World state. */
export const cosmos: PlayerCapability = {
  id: "cosmos",
  title: "Cosmos",
  requirementsHint:
    "Choose a starting layout or edit the bodies directly. Generate a static space world without terrain, then save it as a checkpoint.",
  promptHint:
    "Static celestial systems without ground. Specify the objects and their physical scales and positions.",
  cameraHint:
    "Drag to orbit, scroll to zoom or right-drag to pan. Select a body to inspect its physical radius.",
  viewportLabel: "Generated space system",
  parameters: [layoutField],
  genesis,
  admission,
  review,
  async author(seed, suffix, fields) {
    const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
    const { cosmosDraft, decodeSpaceLayout } = await import("@scenurgy/cosmos-pack/world/input");
    const head = await genesis(context);
    let layout;
    try {
      layout = decodeSpaceLayout(requireField(fields, layoutField.id));
    } catch {
      throw new ContractFault("InvalidRequirement", "/" + layoutField.id, "Invalid space layout");
    }
    return review(context, canonicalJson(cosmosDraft(head, layout)));
  },
  editFields: {
    label: "Edit space layout",
    async recover(request) {
      // A direct JSON edit can add obligations the basic control cannot
      // represent. Prove a full round trip rather than erasing those edits.
      const admitted = await review(request, request.command);
      const { readCosmosLayout, cosmosDraft } = await import("@scenurgy/cosmos-pack/world/input");
      const layout = readCosmosLayout(admitted.ir);
      if (!layout || request.hash !== admitted.hash) return;
      const draft = cosmosDraft(await genesis(request), layout, admitted.ir.commandId);
      const rebuilt = await review(request, canonicalJson(draft));
      if (rebuilt.hash !== admitted.hash) return;
      return new Map([[layoutField.id, editableLayout(layout)]]);
    },
  },
  async open(source, controls, telemetry, signal) {
    signal.throwIfAborted();
    const { openCosmos } = await import("./cosmos/session");
    return openCosmos(source, controls, telemetry, signal);
  },
};

export const registration = { order: 60, capability: cosmos } satisfies PlayerRegistration;
