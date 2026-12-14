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
import { editableLayout, layoutField } from "./levels/form";

/** The opt-in edition shares a grammar, not the historical signed catalog or geometry. */
export function levelPlayer(edition: "static" | "interactive"): PlayerCapability {
  /** @param context - Host-issued seed and root, never selected by the layout.
   * @returns The exact pinned Levels installation. Cold discovery needs no renderer. */
  async function genesis(context: PlayerDraftContext) {
    const { levelsWorld } = await import("@scenurgy/levels-pack/world/input");
    return playerGenesis(context, (await levelsWorld(edition)).metadata.lock);
  }

  /** @param context - Retained host address. @returns Read-only editing grant. */
  async function admission(context: PlayerDraftContext) {
    const { levelsAuthority, levelsWorld } = await import("@scenurgy/levels-pack/world/input");
    const { metadata } = await levelsWorld(edition);
    return { metadata, authority: levelsAuthority(playerGenesis(context, metadata.lock)) };
  }

  /** @param context - Fresh root issued by the player.
   * @param command - Exact authored or imported wire bytes.
   * @returns An admitted request or refusal, never a partially interpreted command. */
  async function review(context: PlayerDraftContext, command: string) {
    const { readLevelLayout } = await import("@scenurgy/levels-pack/world/input");
    const { metadata, authority } = await admission(context);
    const result = await new GenerationGateway(metadata, authority).admit(command);
    if (result.kind !== "Admitted" || !readLevelLayout(result.ir))
      throw new ContractFault("InvalidRequirement", "/constraints", "Unsupported level graph");
    return { ...context, command, hash: result.hash, ir: result.ir };
  }

  /** One recipient for all arrangements. Its preview settings cannot write World state. */
  return {
    ...(edition === "interactive" && { checkpointContinuation: true as const }),
    id: edition === "interactive" ? "levels-interactive" : "levels",
    title: edition === "interactive" ? "Levels with interactions" : "Levels",
    requirementsHint:
      "Choose a level, edit the graph or give broad constraints. Generate a connected interior and save its checkpoint.",
    promptHint:
      "Connected rooms, halls, decks, curves, stairs and adjustable architectural finishes.",
    cameraHint:
      edition === "interactive"
        ? "Use the mechanism controls, then Walk on ground. Unsupported layouts remain inspection only."
        : "Drag to look, fly with WASD or arrows, or step through fitted viewpoints. Inspection only; doors are static.",
    viewportLabel: "Generated interior",
    parameters: [layoutField],
    genesis,
    admission,
    review,
    async author(seed, suffix, fields) {
      const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
      const { levelsDraft, decodeLevel } = await import("@scenurgy/levels-pack/world/input");
      const head = await genesis(context);
      let layout;
      try {
        layout = decodeLevel(requireField(fields, layoutField.id));
      } catch {
        throw new ContractFault("InvalidRequirement", "/" + layoutField.id, "Invalid level layout");
      }
      return review(context, canonicalJson(levelsDraft(head, layout)));
    },
    editFields: {
      label: "Edit level layout",
      async recover(request) {
        // A direct JSON edit can add obligations the basic control cannot
        // represent. Prove a full round trip rather than erasing those edits.
        const admitted = await review(request, request.command);
        const { readLevelLayout, levelsDraft } = await import("@scenurgy/levels-pack/world/input");
        const layout = readLevelLayout(admitted.ir);
        if (!layout || request.hash !== admitted.hash) return;
        const draft = levelsDraft(await genesis(request), layout, admitted.ir.commandId);
        const rebuilt = await review(request, canonicalJson(draft));
        if (rebuilt.hash !== admitted.hash) return;
        return new Map([[layoutField.id, editableLayout(layout)]]);
      },
    },
    async open(source, controls, telemetry, signal) {
      signal.throwIfAborted();
      const { openLevels } = await import("./levels/session");
      return openLevels(source, controls, telemetry, signal, edition);
    },
  };
}

export const levels = levelPlayer("static");

export const registration = { order: 65, capability: levels } satisfies PlayerRegistration;
