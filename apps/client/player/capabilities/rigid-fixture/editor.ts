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
import type { InteractionPresentation } from "../../interaction-list";
import type { RigidFixtureFields, RigidFixtureScenario } from "@scenurgy/generation/rigid-fixture";

/** Trusted UI composition only. No part, mesh, control or scenario is ever
 * selected from a user-supplied string, bookmark payload or Models card. */
export interface FixturePresentation {
  readonly view: string;
  readonly section: string;
  readonly scale?: InteractionPresentation;
}
interface FixtureFamily extends FixturePresentation {
  readonly id: string;
  readonly title: string;
  readonly order: number;
  readonly forms: readonly RigidFixtureFields[];
  readonly catalog: (id: string) => string | undefined;
  readonly load: (id: string) => Promise<RigidFixtureScenario | undefined>;
}

export type FixtureRecipient = Pick<
  RigidFixtureScenario,
  "installation" | "authority" | "draft" | "capability" | "demand" | "restore"
>;
type Dial = RigidFixtureFields["fields"][number];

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
        label: label + " · " + String(min) + " to " + String(max) + " / step " + String(step),
        ...(min < 0 && { inputMode: "text" as const }),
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
    !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(text) ||
    !Number.isFinite(value) ||
    Object.is(value, -0) ||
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
function fixturePlayer(
  family: FixtureFamily,
  form: RigidFixtureFields,
  catalog: string,
): PlayerCapability {
  // A menu digest is only a route. The installation must independently
  // reproduce it, and the form must belong to that exact scenario. This
  // also catches a stale editor before it can draft against another schema.
  async function load(): Promise<FixtureRecipient> {
    const kit = await family.load(form.id);
    if (
      !kit ||
      kit.id !== form.id ||
      (await kit.installation()).metadata.lock !== catalog ||
      (kit.fields !== form.fields && canonicalJson(kit.fields) !== canonicalJson(form.fields))
    )
      throw new ContractFault("InvalidRequirement", "/catalog", "Unavailable fixture edition");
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
    throw new ContractFault("InvalidRequirement", "/constraints", "Unsupported fixture assignment");
  }
  return {
    // Retain the first public menu handle. The installed catalog, not
    // this presentation ID, distinguishes the sibling deployments.
    id: family.id,
    title: form === family.forms[0] ? family.title : form.label + " with interactions",
    parameters: form.fields.map(parameter),
    checkpointContinuation: true,
    requirementsHint:
      form.label +
      ": Set initial dimensions and pose. Generate, interact with the moving parts, then save to keep the pose.",
    cameraHint: "Drag to orbit and scroll to zoom. This inspection has no walking surface.",
    viewportLabel: "Interactive " + family.view,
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
      const [{ openFixture }, kit] = await Promise.all([import("./session"), load()]);
      return openFixture(kit, source, controls, telemetry, signal, family);
    },
  };
}

/** @param family - An opt-in, statically linked menu declaration. Its
 * first form owns the menu title. Other editions retain separate catalogs
 * under the same handle without expanding the primary recipient's grants.
 * @returns An ordinary Player registration for the existing discovery glob. */
export function fixtureRegistration(family: FixtureFamily): PlayerRegistration {
  const keys = new Set<string>();
  const locks = new Set<string>();
  const [primary, ...alternatives] = family.forms.map((form) => {
    const catalog = family.catalog(form.id);
    if (!catalog || !/^[a-f0-9]{64}$/u.test(catalog) || locks.has(catalog) || keys.has(form.id))
      throw Error("Missing or ambiguous fixture edition");
    locks.add(catalog);
    keys.add(form.id);
    return { label: form.label, catalog, capability: fixturePlayer(family, form, catalog) };
  });
  if (!primary) throw Error("Missing primary fixture editor");
  return {
    order: family.order,
    capability: primary.capability,
    ...(alternatives.length && { tools: { primary: primary.label, alternatives } }),
  };
}
