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

// No provider code or renderer in the eager registration. An old Furniture
// layout has a different vocabulary and cannot inherit an occupancy grant.
const load = async () => (await import("@scenurgy/interior-pack/chair-rest")).joinerySeatScenario;

/** @param context - Independent root allocated by Player, not a claim from the draft. */
async function genesis(context: PlayerDraftContext) {
  const { metadata } = await (await load()).installation();
  return playerGenesis(context, metadata.lock);
}
async function admission(context: PlayerDraftContext) {
  const kit = await load();
  const { metadata } = await kit.installation();
  return { metadata, authority: kit.authority(playerGenesis(context, metadata.lock)) };
}

/** @param context - Trusted identity. @param command - Raw Director wire.
 * The current edition admits only installations the recipient can reopen.
 * Do not discard unrelated requirements by retaining only chair options. */
async function review(context: PlayerDraftContext, command: string) {
  const kit = await load();
  const { metadata, authority } = await admission(context);
  const gateway = new GenerationGateway(metadata, authority);
  const checked = await gateway.admit(command);
  if (checked.kind === "Admitted" && !checked.ir.commandId.startsWith("resthost:")) {
    const exact = kit.draft(
      playerGenesis(context, metadata.lock),
      kit.demand(checked.ir),
      checked.ir.commandId,
    );
    const recomputed = await gateway.admit(canonicalJson(exact));
    if (
      recomputed.kind === "Admitted" &&
      canonicalJson(recomputed.ir) === canonicalJson(checked.ir)
    )
      return { ...context, command, hash: checked.hash, ir: checked.ir };
  }
  throw new ContractFault("InvalidRequirement", "/constraints", "Unsupported occupancy assignment");
}

const capability: PlayerCapability = {
  id: "seating",
  title: "Chair with seating",
  parameters: [
    {
      id: "style",
      label: "Seat construction",
      initial: "upholstered",
      choices: ["upholstered", "ladder"],
    },
    { id: "wood", label: "Chair timber", initial: "walnut", choices: ["oak", "walnut"] },
  ],
  requirementsHint:
    "Build one chair. Choose which of two articulated test bodies sits, then stand and let the other take a turn.",
  cameraHint:
    "Drag to orbit. Scroll or pinch to zoom. The coloured bodies show the exact contact geometry.",
  viewportLabel: "Seat contact inspection",
  checkpointContinuation: true,
  genesis,
  admission,
  review,
  async author(seed, suffix, fields) {
    const style = requireField(fields, "style"),
      wood = requireField(fields, "wood");
    if ((style !== "ladder" && style !== "upholstered") || (wood !== "oak" && wood !== "walnut"))
      throw new ContractFault("InvalidRequirement", "/chair", "Unknown chair construction");
    const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
    const kit = await load();
    const draft = kit.draft(await genesis(context), { style, wood }, "player:generate-" + suffix);
    return review(context, canonicalJson(draft));
  },
  async open(source, controls, telemetry, signal) {
    signal.throwIfAborted();
    const { openSeating } = await import("./seating/session");
    return openSeating(source, controls, telemetry, signal);
  },
};

export const registration: PlayerRegistration = { order: 69, capability };
