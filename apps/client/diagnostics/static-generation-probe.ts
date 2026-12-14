import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { FloorEvidence, GenerationExecution } from "@scenurgy/generation";
import { interiorManifest } from "@scenurgy/interior-pack";
import { captureRoleSnapshot } from "@scenurgy/solver";
import type { RoleScope } from "@scenurgy/solver";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { WorldJournal, WorldProtocol } from "@scenurgy/world";
import type { AssetBinding, Attempt, QueryDraft } from "@scenurgy/world";
import type { ComputePool } from "../compute/compute-pool";
import { loadWorkerCatalog } from "../compute/logic/logic-input";
import type { LogicalAuthority, LogicalManifest } from "../compute/logic/logic-input";
import { runWorkerLogical } from "../compute/logic/logical-client";
import { runStaticAsset } from "../assets/committed/static-asset-client";
import { RootCheckpointStore } from "../world/root-checkpoint-store";
import { materializeWorldAssetView } from "../world/world-asset-view";
import type { WorldAssetView } from "../world/world-asset-view";

/** Evidence of a public generated fixture, independent of viewer readiness. */
interface StaticGenerationReport {
  /** Exactly one published World revision. */ readonly revision: number;
  /** Entity returned by the public query after publication. */ readonly owner: string;
  /** Accepted native recipe digest. */ readonly recipe: string;
  /** Required floor interfaces established on the actual reference triangles. */ readonly contacts?: number;
  /** Present only on an explicit IndexedDB save or load. */ readonly checkpoint?: string;
  /** The fresh continuation timeline, never the saved writer. */ readonly continuation?: string;
  /** GPU-independent view rebuilt from the recovered World binding. */ readonly view: WorldAssetView;
  /** Parent linking installation to the generation and demand traces. */ readonly trace: TraceCarrier;
}

/** @param value - Fixture-owned stable identity. @returns Branded durable ID. */
const id = (value: string) => parseDurableId(value, "");

/** @param manifest - Linked or authored plain catalog manifest. @returns Exact canonical manifest pin and byte text. */
async function manifestEntry(manifest: {
  readonly namespace: string;
  readonly version: string;
}): Promise<LogicalManifest> {
  const { namespace, version } = manifest;
  return {
    pin: { namespace, version, digest: await canonicalHash(manifest) },
    text: canonicalJson(manifest),
  };
}

/**
 * Run one offline World.Generate through the real browser logical and asset
 * workers, then query the committed entity. The synthetic scene grants a
 * finite known floor and one scoped new asset. It carries no terrain or
 * resident simulation and is used by the explicit foundation fixture only.
 * @param pool - Existing pool shared with all other reference operations.
 * @param telemetry - Diagnostics and W3C cross-worker context.
 * @param signal - Reference page lifetime.
 * @param checkpoint - Explicit safe save or a trusted fixture digest to reopen.
 * @returns Observed published ID, contacts (new proofs only) and durable pin.
 */
export async function runStaticGenerationProbe(
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  signal: AbortSignal,
  checkpoint?: string,
): Promise<StaticGenerationReport> {
  const span = telemetry.start("probe.world.static");
  const parent = telemetry.inject(span);
  let outcome: "ok" | "error" = "error";
  try {
    const interior = await manifestEntry(interiorManifest);
    const setting = parseSymbol("fixture:workshop", "");
    const testSetting = {
      schemaVersion: 1,
      namespace: "fixture",
      version: "1.0.0",
      dependencies: [interior.pin],
      symbols: [{ id: setting, kind: "setting", label: "Reference workshop" }],
    };
    const manifests = [interior, await manifestEntry(testSetting)];
    const catalog = await loadWorkerCatalog(manifests, signal);
    const world = id("fixture:world"),
      timeline = id("fixture:main"),
      frame = id("fixture:surface");
    const owner = id("fixture:chair"),
      raised = id("fixture:raised");
    const seed = parseWorldSeed(1729);
    const type = parseSymbol("interior:Chair", "");
    const provider = parseSymbol("interior:joineryChair", "");
    const role = parseLocalId("seat", "");
    const context = { setting, continuity: id("fixture:story") };
    const bounds = { min: [-2, 0, -2], max: [2, 2, 2] } as const;
    const floor: FloorEvidence = { frame, height: 0, min: [-2, -2], max: [2, 2] };
    const authority: LogicalAuthority = {
      context,
      scope: { frame, ...bounds },
      allowPartial: false,
    };
    const catalogPin = catalog.lock;
    const observation = telemetry.extract(parent);
    const genesis = {
      world,
      timeline,
      seed,
      catalog: catalogPin,
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
    const archive =
      checkpoint === undefined
        ? undefined
        : new RootCheckpointStore(indexedDB, (phase) => telemetry.observe(phase, observation));
    if (archive !== undefined && checkpoint !== undefined && checkpoint !== "save") {
      // Cold restore uses trusted fixture pins and the original receipt. No
      // solve, generation, mutation or rehearsal of historical effects occurs.
      const continuation = id("fixture:fork-" + crypto.randomUUID());
      const restored = await archive.restore(checkpoint, genesis, continuation);
      const receipt = restored.inheritedReceipt(timeline, id("fixture:chair-command"));
      const binding = restored.read().asset(owner);
      if (receipt?.kind !== "Committed" || receipt.outcome.bindings[role] !== owner || !binding)
        throw new Error("Saved fixture has no matching asset and command receipt");
      const view = await materializeWorldAssetView(
        restored,
        { owner, type, setting, manifests, level: 0 },
        pool,
        telemetry,
        signal,
        parent,
      );
      outcome = "ok";
      return {
        revision: restored.head().revision,
        owner,
        recipe: binding.recipe.digest,
        checkpoint,
        continuation,
        view,
        trace: parent,
      };
    }
    const journal = new WorldJournal(genesis, {
      instrumentation: { start: (phase) => telemetry.observe(phase, observation) },
    });
    const protocol = new WorldProtocol(
      journal,
      catalog,
      {
        generation: { ...authority, world, timeline, seed, catalogId: catalogPin },
        read: {
          world,
          timeline,
          ...context,
          entities: [owner, raised],
          subjects: [],
          relations: [],
        },
        canGenerate: true,
      },
      { start: (phase) => telemetry.observe(phase, observation) },
    );
    const draft: GenerationDraft = {
      schemaVersion: 1,
      op: "World.Generate",
      world,
      timeline,
      catalog: catalogPin,
      commandId: "fixture:chair-command",
      context,
      scope: { ...authority.scope, unit: "m" },
      entities: [{ id: role, type, reuse: "new" }],
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      constraints: [],
    };
    const shifted: GenerationDraft = { ...draft, commandId: "fixture:raised-command" };
    const cases = new Map([
      [draft.commandId, { owner, request: canonicalJson(draft), height: 0 }],
      [shifted.commandId, { owner: raised, request: canonicalJson(shifted), height: 0.1 }],
    ]);
    const checked = new WeakMap<
      Attempt,
      { readonly binding: AssetBinding; readonly contacts: number }
    >();
    let acceptedContacts = 0;
    const execution: GenerationExecution = {
      authorize: (ticket) => {
        const planned = cases.get(ticket.intent.commandId);
        return planned === undefined
          ? undefined
          : {
              world,
              timeline,
              continuity: context.continuity,
              genesisTypes: [type],
              roles: [role],
              subjectGenesis: [],
              destroyIds: [],
              assetBindings: [
                { owner: planned.owner, frame, provider, packageDigest: interior.pin.digest },
              ],
            };
      },
      solve: async ({ ticket, snapshot, attempt, signal: stop }) => {
        const planned = cases.get(ticket.intent.commandId);
        if (planned === undefined) return { kind: "Unresolved", reason: "Unsupported" };
        const scopes: readonly RoleScope[] = [
          {
            role,
            existing: [],
            existingComplete: true,
            fresh: [{ id: planned.owner, types: [type] }],
            freshComplete: true,
          },
        ];
        const solution = await runWorkerLogical(
          pool,
          telemetry,
          {
            request: planned.request,
            hash: ticket.intent.hash,
            authority,
            manifests,
            scopes,
            snapshot: captureRoleSnapshot(ticket.ir, snapshot.head, snapshot.view, scopes),
          },
          stop,
          parent,
        );
        if (
          solution.result.kind !== "Witness" ||
          solution.result.assignment[role] !== planned.owner
        )
          return { kind: "Unresolved", reason: "IncompleteContext" };
        const pose = { position: [0.28, planned.height, -0.32], rotation: [0, 0, 0, 1] } as const;
        const asset = await runStaticAsset(
          pool,
          {
            type,
            provider,
            setting,
            manifests,
            operation: {
              params: {},
              frame,
              scope: bounds,
              reads: [
                {
                  key: "floor",
                  contract: parseSymbol("interior:groundContact", ""),
                  coverage: "complete",
                  value: { height: floor.height, min: floor.min, max: floor.max },
                },
              ],
              dependencyFingerprint: await canonicalHash(floor),
              catalog: catalogPin,
              seed,
              feature: planned.owner,
              token: {
                world,
                timeline,
                writerEpoch: attempt.head.writerEpoch,
                revision: attempt.head.revision,
                session: ticket.intent.commandId,
                branch: role,
                job: parseLocalId("chair", ""),
              },
              budget: { bytes: 1024 * 1024, triangles: 12000, work: 128 },
            },
            placement: { pose, floor },
          },
          telemetry,
          stop,
          parent,
        );
        if (asset.kind !== "Witness")
          return {
            kind: "Unresolved",
            reason: asset.kind === "Unknown" ? asset.reason : "SearchExhausted",
          };
        const binding = {
          schemaVersion: 1,
          owner: planned.owner,
          frame,
          pose,
          recipe: asset.recipe,
        } as const;
        checked.set(attempt, { binding, contacts: asset.placement.contacts.length });
        return {
          kind: "Candidate",
          proposal: {
            events: [
              { kind: "Entity.Genesis", entity: { id: planned.owner, types: [type] } },
              { kind: "Asset.Bind", binding },
            ],
            bindings: { [role]: planned.owner },
          },
        };
      },
      verify: ({ before, after, proposal }, { attempt }) => {
        const expected = checked.get(attempt);
        if (expected === undefined) return false;
        const { binding, contacts } = expected;
        const joined = after.asset(binding.owner);
        if (
          joined === undefined ||
          before.entity(binding.owner) !== undefined ||
          after.entity(binding.owner)?.types[0] !== type ||
          proposal.bindings[role] !== binding.owner ||
          canonicalJson(joined) !== canonicalJson(binding) ||
          contacts !== 4
        )
          return false;
        acceptedContacts = contacts;
        return true;
      },
    };
    const coordinator = new GenerationCoordinator(protocol, journal, execution, {
      observe: (phase) => telemetry.observe(phase, observation),
    });
    const committed = await coordinator.handle(canonicalJson(draft), signal);
    if (committed.kind !== "Committed")
      throw new Error("Static fixture did not commit: " + committed.kind);
    const duplicate = await coordinator.handle(draft, signal);
    if (duplicate.kind !== "GenerationFinalized")
      throw new Error("Static fixture lost its original receipt");
    // The unsuccessful negative control below can retain a retryable claim.
    // Archive only this quiescent prefix, not an active command with no receipt.
    const saved = await archive?.save(journal);
    // A separate legal command supplies an explicit raised pose that fails
    // its support probe. That attempt must not publish a second entity.
    const unsupported = await coordinator.handle(shifted, signal);
    if (
      unsupported.kind !== "Unresolved" ||
      unsupported.reason !== "SearchExhausted" ||
      journal.read().entity(raised) !== undefined ||
      journal.head().revision !== committed.outcome.revision
    )
      throw new Error("Raised asset escaped its support check");
    const query: QueryDraft = {
      schemaVersion: 1,
      op: "World.Query",
      world,
      timeline,
      catalog: catalogPin,
      revision: committed.outcome.revision,
      selector: { kind: "entity", id: owner },
    };
    const observed = await coordinator.handle(query, signal);
    const binding = journal.read().asset(owner);
    if (observed.kind !== "Query" || observed.entities[0]?.id !== owner || binding === undefined)
      throw new Error("Committed static object is unavailable to the query");
    // Re-open from authoritative prefixes. Any pre-commit mesh is already
    // gone from the worker because the trial returned only bounded evidence.
    const restored = WorldJournal.recover(
      genesis,
      structuredClone({
        head: journal.head(),
        batches: journal.batches(undefined, 10),
        receipts: journal.commandReceipts(undefined, 10),
      }),
    );
    const view = await materializeWorldAssetView(
      restored,
      { owner, type, setting, manifests, level: 0 },
      pool,
      telemetry,
      signal,
      parent,
    );
    if (
      restored.head().revision !== observed.head.revision ||
      view.geometry.digest !== binding.recipe.digest
    )
      throw new Error("A recovered visual demand changed the accepted World");
    outcome = "ok";
    return {
      revision: observed.head.revision,
      owner,
      recipe: binding.recipe.digest,
      contacts: acceptedContacts,
      ...(saved === undefined ? {} : { checkpoint: saved }),
      view,
      trace: parent,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
