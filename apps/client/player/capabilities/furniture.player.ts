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
import {
  furnitureWorldCatalogs,
  furnitureWorldFields,
} from "@scenurgy/furniture-pack/world/fields";
import type { FurnitureWorldFields } from "@scenurgy/furniture-pack/world/fields";
import type { FurnitureWorldScenario } from "@scenurgy/furniture-pack/world/scenario";

// Keep menu discovery inert. This projection's authority is the pack's opt-in
// installation, not a Gallery builder, preset ID or the origin of a saved JSON.
export type FurnitureScenario = Pick<
  FurnitureWorldScenario,
  "installation" | "authority" | "draft" | "capability" | "demand" | "restore"
>;

type Dial = FurnitureWorldFields["fields"][number];

/** Short integer ranges are convenient selects. Body dimensions and hinge
 * settings show the pack's real units and scale, not a second editor schema. */
function parameter({ id, label, initial, min, max, step, choices }: Dial): PlayerParameter {
  const options =
    choices ??
    (step === 1 && max - min <= 12
      ? Array.from({ length: max - min + 1 }, (_, i) => String(min + i))
      : undefined);
  return options
    ? { id, label, initial, choices: options }
    : {
        id,
        label: label + " · " + String(min) + "–" + String(max) + " / step " + String(step),
        initial,
      };
}

/** Refuse a malformed count or off-grid measurement instead of silently
 * substituting a nearby value on the way to a permanent generation record. */
function readDial({ id, min, max, step }: Dial, raw: string) {
  const text = raw.trim();
  const value = Number(text);
  const steps = (value - min) / step;
  if (
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(text) ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    Math.abs(steps - Math.round(steps)) > 1e-7
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/" + id,
      "Expected a measurement on the displayed scale",
    );
  return [id, value] as const;
}

/** Each sibling author owns a separate catalog and form. Only this local
 * registration can dispatch it, never an identifier supplied by a save. */
function furniturePlayer(form: FurnitureWorldFields): PlayerCapability {
  async function load(): Promise<FurnitureScenario> {
    const { furnitureWorldScenarios } = await import("@scenurgy/furniture-pack/world/scenario");
    const kit = furnitureWorldScenarios.find((item) => item.id === form.id);
    if (!kit) throw Error("Uninstalled furniture tool");
    return kit;
  }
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
    // Retain the first public menu handle. The installed catalog, not
    // this presentation ID, distinguishes the sibling deployments.
    id: "furniture-dresser",
    title: form.id === "dresser" ? "Dresser with interactions" : form.label + " with interactions",
    parameters: form.fields.map(parameter),
    checkpointContinuation: true,
    requirementsHint:
      form.label + ": Choose a piece above, then interact with its parts. Save to keep the pose.",
    cameraHint: "Drag to orbit and scroll to zoom. This inspection has no walking surface.",
    viewportLabel: "Interactive furniture",
    admission,
    genesis,
    review,
    async author(seed, suffix, fields) {
      const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
      const kit = await load();
      const edits = Object.fromEntries(
        form.fields.map((dial) => readDial(dial, requireField(fields, dial.id))),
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

const [first, ...siblings] = furnitureWorldFields;
if (!first || first.id !== "dresser") throw Error("Missing primary furniture editor");

export const registration: PlayerRegistration = {
  order: 67,
  capability: furniturePlayer(first),
  tools: {
    primary: first.label,
    alternatives: siblings.map((form) => {
      const catalog = furnitureWorldCatalogs[form.id];
      if (!catalog) throw Error("Missing furniture catalog");
      return { label: form.label, catalog, capability: furniturePlayer(form) };
    }),
  },
};
