import type { GalleryValues } from "@scenurgy/asset-sdk";
import { canonicalAssetRecipe } from "@scenurgy/asset-sdk";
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
import { GenerationCoordinator } from "../execution/coordinator";
import type { GenerationExecution } from "../execution/coordinator";
import { buildFiniteLayoutProposal } from "../execution/finite-layout-proposal";
import type { InstalledLayoutCapability } from "../execution/installed-layouts";
import { verifyMechanismContinuation, WorldProtocol } from "@scenurgy/world";
import type { AssetBinding, WorldHead, WorldJournal } from "@scenurgy/world";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { installRigidFixture, RigidFixtureFields } from "./installation";
import { fitsFixtureScope } from "./travel";
export { installRigidFixture } from "./installation";
export type { RigidFixtureFields, RigidFixturePin, RigidFixtureProvider } from "./installation";

interface FixtureEdition extends RigidFixtureFields {
  readonly namespace: string;
  readonly stem: string;
  readonly type: QualifiedSymbol;
  readonly bounds: AssetBounds;
  readonly requirement: string;
  readonly rules: {
    readonly setting: QualifiedSymbol;
    readonly operation: QualifiedSymbol;
  };
  readonly installation: () => ReturnType<typeof installRigidFixture>;
}

/** One isolated finite receiver, not a room or an outdoor layout. Every
 * installation binds its own immutable vocabulary, authority, measured birth
 * and exact replay proof. Only the execution and verification are shared. */
export function createRigidFixtureScenario(edition: FixtureEdition) {
  const { id, stem, type, rules, installation, requirement } = edition;
  const prefix = edition.namespace + ":";
  const scenario = freezeData({
    owner: parseDurableId(prefix + "scenario" + stem, ""),
    context: {
      setting: rules.setting,
      continuity: parseDurableId(prefix + "standalone", ""),
    },
    scope: {
      frame: parseDurableId(prefix + "scenarioFrame", ""),
      min: edition.bounds.min,
      max: edition.bounds.max,
    },
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
  } as const);
  const role = parseLocalId(id, "");
  const entity = freezeData({ id: scenario.owner, types: [type] });
  const fingerprint = () => canonicalHash([prefix + id + "Scenario/v1", scenario]);
  type Basis = Pick<WorldHead, "world" | "timeline" | "catalog" | "seed">;

  function authority(head: Basis): GenerationAuthority {
    return {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: head.catalog,
      context: scenario.context,
      scope: scenario.scope,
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
      context: scenario.context,
      scope: { ...scenario.scope, unit: "m" },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities: [{ id: role, type, reuse: "new" }],
      constraints: [
        {
          id: requirement,
          op: rules.operation,
          strength: "hard",
          args: [{ ref: role }, canonicalJson(parameters)],
        },
      ],
    };
  }

  /** Normalize the editable dials before producing an ordinary World draft.
   * The scenario reserves one isolated provider occurrence, not a room or floor service. */
  async function request(
    head: Basis,
    edits: GalleryValues,
    signal: AbortSignal,
    commandId = prefix + "make" + stem,
  ) {
    const kit = await installation();
    if (head.catalog !== kit.metadata.lock) throw new RangeError("Uninstalled fixture scenario");
    const recipe = await kit.prepare(edits, await fingerprint(), signal);
    return draft(head, recipe.parameters, commandId);
  }
  /** Preflight the complete supported semantic shape before taking a durable
   * claim. Unsupported authored commands cannot obstruct an unrelated save. */
  function demand(ir: GenerationIR, basis: Basis): GalleryValues | undefined {
    const item = ir.entities[0],
      constraint = ir.constraints[0];
    if (
      ir.expectedRevision !== 0 ||
      ir.world !== basis.world ||
      ir.timeline !== basis.timeline ||
      ir.catalog !== basis.catalog ||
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
      canonicalJson(ir.context) !== canonicalJson(scenario.context) ||
      canonicalJson(ir.scope) !== canonicalJson(scenario.scope) ||
      constraint?.id !== requirement ||
      constraint.strength !== "hard" ||
      constraint.expression.kind !== "call" ||
      constraint.expression.op !== rules.operation ||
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
    // Some source builders also support a static version (e.g. no doors).
    // Never take a durable claim for an absent physical mechanism.
    for (const { id: field, min, max } of edition.fields) {
      const input = (parsed as Record<string, unknown>)[field];
      if (typeof input !== "number" || input < min || input > max) return;
    }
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
  type Install = Awaited<ReturnType<typeof installation>>;
  async function inspect(install: Install, basis: Basis, ir: GenerationIR, signal: AbortSignal) {
    const edits = demand(ir, basis);
    if (!edits) return;
    const recipe = await install.prepare(edits, await fingerprint(), signal);
    const admitted = await new GenerationGateway(install.metadata, authority(basis)).admit(
      canonicalJson(draft(basis, recipe.parameters, ir.commandId)),
    );
    // Full normalized equality, not merely matching type/asset. Unknown rules,
    // narrowed demand, alternate entity or unwanted operands cannot be dropped.
    if (admitted.kind !== "Admitted" || canonicalJson(admitted.ir) !== canonicalJson(ir)) return;
    const checked = await install.build(recipe, signal);
    if (!fitsFixtureScope(checked, scenario.scope)) return;
    const binding = {
      schemaVersion: 1 as const,
      owner: scenario.owner,
      frame: scenario.scope.frame,
      pose: scenario.pose,
      recipe: checked.prepared,
    };
    return proposal(binding);
  }

  /** Register this exact dedicated catalog on the standard host. Opening is
   * inert: building and publication happen only after ordinary command admission. */
  async function capability(): Promise<InstalledLayoutCapability> {
    const install = await installation();
    return {
      catalog: install.metadata.lock,
      open(journal, tracing) {
        const head = journal.head();
        if (head.catalog !== install.metadata.lock)
          throw new RangeError("Foreign fixture scenario");
        const protocol = new WorldProtocol(journal, install.metadata, {
          generation: authority(head),
          canGenerate: head.parent === undefined,
          read: {
            world: head.world,
            timeline: head.timeline,
            ...scenario.context,
            entities: [scenario.owner],
            subjects: [],
            relations: [],
          },
        });
        const execution: GenerationExecution = {
          specialist: prefix + "standalone" + stem,
          authorize({ ir }, { head: current }) {
            const requested = demand(ir, current);
            if (
              !requested ||
              canonicalJson(install.parameterize(requested)) !== canonicalJson(requested)
            )
              throw new ContractFault(
                "InvalidRequirement",
                "/constraints",
                "Unsupported fixture scenario demand",
              );
            if (current.revision !== 0)
              throw new ContractFault(
                "InvalidRequirement",
                "/expectedRevision",
                "Fixture scenario already built",
              );
            return {
              world: current.world,
              timeline: current.timeline,
              continuity: scenario.context.continuity,
              genesisTypes: [type],
              subjectGenesis: [],
              destroyIds: [],
              relationWrites: [],
              roles: ir.entities.map(({ id }) => id),
              assetBindings: [
                {
                  owner: scenario.owner,
                  frame: scenario.scope.frame,
                  provider: install.interaction.provider,
                  packageDigest: install.interaction.packageDigest,
                },
              ],
            };
          },
          async solve({ ticket, snapshot, signal }) {
            if (snapshot.head.revision !== 0 || snapshot.view.asset(scenario.owner))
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
            // F11 recompiles the selected fixture from the admitted request.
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
  async function restore(journal: WorldJournal, signal: AbortSignal) {
    signal.throwIfAborted();
    const { head, view } = journal.snapshot(),
      install = await installation();
    if (head.catalog !== install.metadata.lock) return;
    const asset = view.asset(scenario.owner),
      birth = journal.birthBatch(scenario.owner);
    if (
      !asset ||
      !birth ||
      birth.revision !== 1 ||
      birth.priorRevision !== 0 ||
      birth.world !== head.world ||
      birth.catalog !== head.catalog ||
      canonicalJson(view.entity(scenario.owner)) !== canonicalJson({ ...entity, status: "live" }) ||
      !journal.admittedBatch(birth)
    )
      return;
    try {
      const checked = await install.build(asset.recipe, signal);
      if (
        checked.prepared.dependencyFingerprint !== (await fingerprint()) ||
        !fitsFixtureScope(checked, scenario.scope)
      )
        return;
      const basis = {
        world: birth.world,
        timeline: birth.timeline,
        catalog: birth.catalog,
        seed: head.seed,
      };
      const admitted = await new GenerationGateway(install.metadata, authority(basis)).admit(
        canonicalJson(draft(basis, checked.prepared.parameters, birth.outcome.commandId)),
      );
      if (
        admitted.kind !== "Admitted" ||
        !demand(admitted.ir, basis) ||
        admitted.hash !== birth.outcome.hash
      )
        return;
      const expected = proposal({
        schemaVersion: 1,
        owner: scenario.owner,
        frame: scenario.scope.frame,
        pose: scenario.pose,
        recipe: checked.prepared,
      });
      if (
        canonicalAssetRecipe(expected.events) !== canonicalAssetRecipe(birth.events) ||
        canonicalJson(expected.bindings) !== canonicalJson(birth.outcome.bindings)
      )
        return;
      if (
        !(await verifyMechanismContinuation(
          journal,
          head,
          asset,
          checked.prepared.mechanisms,
          signal,
        ))
      )
        return;
      signal.throwIfAborted();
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
      if (
        error instanceof ContractFault ||
        error instanceof RangeError ||
        error instanceof TypeError
      )
        return;
      throw error;
    }
  }

  return Object.freeze({
    id,
    label: edition.label,
    fields: edition.fields,
    scenario,
    installation,
    authority,
    draft: request,
    demand,
    capability,
    restore,
  });
}

export type RigidFixtureScenario = ReturnType<typeof createRigidFixtureScenario>;
