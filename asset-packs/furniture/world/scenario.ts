import type { GalleryValues } from "@scenurgy/asset-sdk";
import { canonicalAssetRecipe } from "@scenurgy/asset-sdk";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  decodeStrictJson,
  freezeData,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import { GenerationCoordinator, buildFiniteLayoutProposal } from "@scenurgy/generation";
import type { GenerationExecution, InstalledLayoutCapability } from "@scenurgy/generation";
import { WorldProtocol } from "@scenurgy/world";
import type {
  AssetBinding,
  MechanismCommandRequest,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import { key } from "../catalog/stock";
import { dresserScenarioRules, dresserWorldInstallation } from "./interactions";
export { dresserWorldInstallation } from "./interactions";

export const dresserScenario = freezeData({
  owner: parseDurableId("furniture:scenarioDresser", ""),
  context: {
    setting: dresserScenarioRules.setting,
    continuity: parseDurableId("furniture:standalone", ""),
  },
  scope: {
    frame: parseDurableId("furniture:scenarioFrame", ""),
    min: [-4, -1, -4],
    max: [4, 4, 4],
  },
  pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
} as const);
const type = key("kind.dresser"),
  role = parseLocalId("dresser", "");
const entity = freezeData({ id: dresserScenario.owner, types: [type] });
const fingerprint = () => canonicalHash(["furniture:dresserScenario/v1", dresserScenario]);
type Basis = Pick<WorldHead, "world" | "timeline" | "catalog" | "seed">;

export function dresserWorldAuthority(head: Basis): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: dresserScenario.context,
    scope: dresserScenario.scope,
    allowPartial: false,
  };
}
function draft(head: Basis, parameters: GalleryValues, commandId: string): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    commandId,
    expectedRevision: 0,
    context: dresserScenario.context,
    scope: { ...dresserScenario.scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: role, type, reuse: "new" }],
    constraints: [
      {
        id: "joinery",
        op: dresserScenarioRules.operation,
        strength: "hard",
        args: [{ ref: role }, canonicalJson(parameters)],
      },
    ],
  };
}

/** Normalize the editable dials before producing an ordinary World draft.
 * The scenario reserves one isolated provider occurrence, not a room or floor service. */
export async function dresserWorldDraft(
  head: Basis,
  edits: GalleryValues,
  signal: AbortSignal,
  commandId = "furniture:makeDresser",
) {
  const installation = await dresserWorldInstallation();
  if (head.catalog !== installation.metadata.lock)
    throw new RangeError("Uninstalled dresser scenario");
  const recipe = await installation.prepare(edits, await fingerprint(), signal);
  return draft(head, recipe.parameters, commandId);
}
/** Preflight the complete supported semantic shape before taking a durable
 * claim. Unsupported authored commands cannot obstruct an unrelated save. */
export function readDresserWorldDemand(ir: GenerationIR, basis: Basis): GalleryValues | undefined {
  const item = ir.entities[0],
    constraint = ir.constraints[0];
  if (
    ir.expectedRevision !== 0 ||
    ir.seed !== basis.seed ||
    ir.effectiveSeed !== basis.seed ||
    ir.entities.length !== 1 ||
    !item ||
    item.id !== role ||
    item.type !== type ||
    item.reuse !== "new" ||
    item.subject !== undefined ||
    item.worldRef !== undefined ||
    item.design !== undefined ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    ir.constraints.length !== 1 ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    canonicalJson(ir.context) !== canonicalJson(dresserScenario.context) ||
    canonicalJson(ir.scope) !== canonicalJson(dresserScenario.scope) ||
    constraint?.id !== "joinery" ||
    constraint.strength !== "hard" ||
    constraint.expression.kind !== "call" ||
    constraint.expression.op !== dresserScenarioRules.operation ||
    constraint.expression.args.length !== 2
  )
    return;
  const [ref, value] = constraint.expression.args;
  if (
    ref?.kind !== "role" ||
    ref.ref !== role ||
    ref.path.length ||
    value?.kind !== "literal" ||
    value.domain.kind !== "text" ||
    typeof value.value !== "string"
  )
    return;
  const parsed = decodeStrictJson(value.value);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    canonicalJson(parsed) !== value.value
  )
    return;
  return parsed as GalleryValues;
}
function proposal(binding: AssetBinding) {
  const base = buildFiniteLayoutProposal({
    roles: [{ role, entity }],
    relations: [],
    reservations: [],
  });
  return { ...base, events: [...base.events, { kind: "Asset.Bind" as const, binding }] };
}
type Install = Awaited<ReturnType<typeof dresserWorldInstallation>>;
async function inspect(install: Install, basis: Basis, ir: GenerationIR, signal: AbortSignal) {
  const edits = readDresserWorldDemand(ir, basis);
  if (!edits) return;
  const recipe = await install.prepare(edits, await fingerprint(), signal);
  const admitted = await new GenerationGateway(
    install.metadata,
    dresserWorldAuthority(basis),
  ).admit(canonicalJson(draft(basis, recipe.parameters, ir.commandId)));
  // Full normalized equality, not merely matching type/asset. Unknown rules,
  // narrowed demand, alternate entity or unwanted operands cannot be dropped.
  if (admitted.kind !== "Admitted" || canonicalJson(admitted.ir) !== canonicalJson(ir)) return;
  const checked = await install.build(recipe, signal);
  const { bounds } = checked.prepared.construction;
  const travel = [0, 0, 0];
  // The scope must cover the checked rest envelope and its complete slider
  // travel. A future nonlinear provider would need its own swept witness.
  for (const control of checked.prepared.mechanisms.controls)
    for (const output of control.outputs) {
      if (output.kind !== "translate") return;
      for (const i of [0, 1, 2] as const)
        travel[i] = Math.max(travel[i] ?? 0, Math.abs(output.delta[i]));
    }
  for (const i of [0, 1, 2] as const)
    if (
      bounds.min[i] - (travel[i] ?? 0) < dresserScenario.scope.min[i] ||
      bounds.max[i] + (travel[i] ?? 0) > dresserScenario.scope.max[i]
    )
      return;
  const binding = {
    schemaVersion: 1 as const,
    owner: dresserScenario.owner,
    frame: dresserScenario.scope.frame,
    pose: dresserScenario.pose,
    recipe: checked.prepared,
  };
  return proposal(binding);
}

/** Register this exact dedicated catalog on the standard host. Opening is
 * inert: building and publication happen only after ordinary command admission. */
export async function dresserWorldCapability(): Promise<InstalledLayoutCapability> {
  const install = await dresserWorldInstallation();
  return {
    catalog: install.metadata.lock,
    open(journal, tracing) {
      const head = journal.head();
      if (head.catalog !== install.metadata.lock) throw new RangeError("Foreign dresser scenario");
      const protocol = new WorldProtocol(journal, install.metadata, {
        generation: dresserWorldAuthority(head),
        canGenerate: head.parent === undefined,
        read: {
          world: head.world,
          timeline: head.timeline,
          ...dresserScenario.context,
          entities: [dresserScenario.owner],
          subjects: [],
          relations: [],
        },
      });
      const execution: GenerationExecution = {
        specialist: "furniture:standaloneDresser",
        authorize({ ir }, { head: current }) {
          const requested = readDresserWorldDemand(ir, current);
          if (
            !requested ||
            canonicalJson(install.parameterize(requested)) !== canonicalJson(requested)
          )
            throw new ContractFault(
              "InvalidRequirement",
              "/constraints",
              "Unsupported dresser scenario demand",
            );
          if (current.revision !== 0)
            throw new ContractFault(
              "InvalidRequirement",
              "/expectedRevision",
              "Dresser scenario already built",
            );
          return {
            world: current.world,
            timeline: current.timeline,
            continuity: dresserScenario.context.continuity,
            genesisTypes: [type],
            subjectGenesis: [],
            destroyIds: [],
            relationWrites: [],
            roles: ir.entities.map(({ id }) => id),
            assetBindings: [
              {
                owner: dresserScenario.owner,
                frame: dresserScenario.scope.frame,
                provider: install.interaction.provider,
                packageDigest: install.interaction.packageDigest,
              },
            ],
          };
        },
        async solve({ ticket, snapshot, signal }) {
          if (snapshot.head.revision !== 0 || snapshot.view.asset(dresserScenario.owner))
            return { kind: "Unresolved", reason: "RejectedAssignment" };
          try {
            const candidate = await inspect(install, snapshot.head, ticket.ir, signal);
            return candidate
              ? { kind: "Candidate", proposal: candidate }
              : { kind: "Unresolved", reason: "Unsupported" };
          } catch (error) {
            signal.throwIfAborted();
            if (
              error instanceof ContractFault ||
              error instanceof RangeError ||
              error instanceof TypeError
            )
              return { kind: "Unresolved", reason: "RejectedAssignment" };
            throw error;
          }
        },
        async verify(check, { ticket, snapshot, signal }) {
          if (
            check.before !== snapshot.view ||
            check.resultingCatalog !== install.metadata.lock ||
            snapshot.head.revision !== 0
          )
            return false;
          // F11 recompiles the selected joinery from the admitted request.
          const verified = await inspect(install, snapshot.head, ticket.ir, signal);
          return (
            !!verified && canonicalAssetRecipe(verified) === canonicalAssetRecipe(check.proposal)
          );
        },
      };
      return new GenerationCoordinator(protocol, journal, execution, {
        ...tracing,
        maxAttempts: 1,
      });
    },
  };
}

/** Replay is read-only; recheck the original birth and review receipt plus every
 * later command against the real pinned child inventory and monotonic tick. */
export async function restoreDresserWorld(journal: WorldJournal, signal: AbortSignal) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot(),
    install = await dresserWorldInstallation();
  if (head.catalog !== install.metadata.lock) return;
  const asset = view.asset(dresserScenario.owner),
    birth = journal.birthBatch(dresserScenario.owner);
  if (
    !asset ||
    !birth ||
    birth.revision !== 1 ||
    birth.priorRevision !== 0 ||
    birth.world !== head.world ||
    birth.catalog !== head.catalog ||
    canonicalJson(view.entity(dresserScenario.owner)) !==
      canonicalJson({ ...entity, status: "live" }) ||
    !journal.admittedBatch(birth)
  )
    return;
  try {
    const checked = await install.build(asset.recipe, signal);
    if (checked.prepared.dependencyFingerprint !== (await fingerprint())) return;
    const basis = {
      world: birth.world,
      timeline: birth.timeline,
      catalog: birth.catalog,
      seed: head.seed,
    };
    const admitted = await new GenerationGateway(
      install.metadata,
      dresserWorldAuthority(basis),
    ).admit(canonicalJson(draft(basis, checked.prepared.parameters, birth.outcome.commandId)));
    if (admitted.kind !== "Admitted" || admitted.hash !== birth.outcome.hash) return;
    const expected = proposal({
      schemaVersion: 1,
      owner: dresserScenario.owner,
      frame: dresserScenario.scope.frame,
      pose: dresserScenario.pose,
      recipe: checked.prepared,
    });
    if (
      canonicalAssetRecipe(expected.events) !== canonicalAssetRecipe(birth.events) ||
      canonicalJson(expected.bindings) !== canonicalJson(birth.outcome.bindings)
    )
      return;
    const profiles = new Map(
      checked.prepared.mechanisms.controls.map((c) => [
        mechanismAddressKey(c),
        canonicalJson({
          initial: c.initial,
          durationTicks: c.durationTicks,
          ...(c.stops && { stops: c.stops }),
        }),
      ]),
    );
    let last = 0;
    for (let revision = 2; revision <= head.revision; revision++) {
      signal.throwIfAborted();
      const batch = journal.batchAtRevision(revision),
        event = batch?.events[0];
      if (
        !batch ||
        batch.events.length !== 1 ||
        event?.kind !== "Mechanism.Command" ||
        !journal.admittedBatch(batch) ||
        batch.world !== head.world ||
        batch.catalog !== head.catalog
      )
        return;
      const { address, recipe, profile, acceptedTick, action } = event.mechanism;
      if (
        address.owner !== asset.owner ||
        recipe !== asset.recipe.digest ||
        acceptedTick < last ||
        profiles.get(
          mechanismAddressKey({ path: address.occurrencePath, id: address.controlId }),
        ) !== canonicalJson(profile)
      )
        return;
      const command: MechanismCommandRequest = {
        schemaVersion: 1,
        world: batch.world,
        timeline: batch.timeline,
        catalog: batch.catalog,
        commandId: batch.outcome.commandId,
        expectedRevision: revision - 1,
        address,
        action,
      };
      if ((await canonicalHash({ operation: "Mechanism.Command", command })) !== batch.outcome.hash)
        return;
      last = acceptedTick;
    }
    if (journal.head() !== head || journal.read() !== view) return;
    return {
      ...checked,
      owner: asset.owner,
      frame: asset.frame,
      pose: asset.pose,
      revision: head.revision,
    };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ContractFault || error instanceof RangeError || error instanceof TypeError)
      return;
    throw error;
  }
}
