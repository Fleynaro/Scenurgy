import { canonicalAssetRecipe } from "@scenurgy/asset-sdk";
import type { ProviderJobToken } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  decodeStrictJson,
  freezeData,
  GenerationGateway,
  loadCatalog,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import { buildFiniteLayoutProposal, GenerationCoordinator } from "@scenurgy/generation";
import type { GenerationExecution, InstalledLayoutCapability } from "@scenurgy/generation";
import { clearRestLanes, resolveRestPort, restoreRestRuntime } from "@scenurgy/generation/rest";
import { WorldProtocol } from "@scenurgy/world";
import type { AssetBinding, WorldHead, WorldJournal } from "@scenurgy/world";
import { interiorManifest } from "../../index";
import { decodeChairParameters } from "./parameters";
import type { ChairParameters } from "./parameters";
import { JoineryChairProvider } from "./provider";
import { interior } from "./stock";
import { joinerySeat } from "./rest-contract";

const id = (name: string) => parseDurableId("interior:" + name, "");
const actorType = interior("KinematicOccupant");
const type = interior("Chair");
const witness = interior("occupation.v1"),
  relation = interior("isSeated");
const operation = interior("chairAssignment");
const owner = id("restChair");
const crew = freezeData([
  { id: id("visitorA"), waiting: [-0.65, 1.25] },
  { id: id("visitorB"), waiting: [0.65, 1.25] },
] as const);
const context = freezeData({ setting: interior("seatingScenario"), continuity: id("seatingTest") });
const scope = freezeData({ frame: id("seatFrame"), min: [-2, 0, -2], max: [2, 2.5, 2] } as const);
const floor = freezeData({ frame: scope.frame, min: [-2, -2], max: [2, 2], height: 0 } as const);
const pose = freezeData({ position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const);
const subjects = freezeData([
  { role: parseLocalId("chair", ""), entity: { id: owner, types: [type] } },
  ...crew.map((a, i) => ({
    role: parseLocalId("actor" + String(i), ""),
    entity: { id: a.id, types: [actorType] },
  })),
]);
// The installed catalog extends the furniture vocabulary without reinterpreting
// the immutable joinery provider in any existing furnishing or Site world.
const manifest = {
  ...interiorManifest,
  version: "1.2.0-seating",
  symbols: [
    ...interiorManifest.symbols,
    { kind: "type", id: actorType, label: "Articulated kinematic occupant" },
    { kind: "value", id: witness, label: "Measured chair occupancy and transition" },
    { kind: "setting", id: context.setting, label: "Reserved chair and occupants" },
    {
      kind: "operation",
      id: operation,
      label: "Chair construction matches",
      signature: {
        args: [{ kind: "entity" }, { kind: "text" }],
        result: { kind: "boolean" },
      },
    },
    {
      kind: "operation",
      id: relation,
      label: "Occupant physically seated",
      signature: {
        args: [{ kind: "entity" }, { kind: "entity" }],
        result: { kind: "boolean" },
        relation: { traversal: "direct" },
      },
    },
  ],
};

async function install() {
  const packageDigest = await canonicalHash(manifest);
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest: packageDigest }],
    { read: (pin) => Promise.resolve(pin.digest === packageDigest ? bytes : undefined) },
  );
  return { metadata, packageDigest };
}
let pending: ReturnType<typeof install> | undefined;
const installation = () => (pending ??= install());
type Basis = Pick<WorldHead, "world" | "catalog" | "timeline" | "seed">;
export type SeatChoice = Pick<ChairParameters, "style" | "wood">;
function authority(head: Basis): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context,
    scope,
    allowPartial: false,
  };
}
function draft(head: Basis, edits: SeatChoice, commandId: string): GenerationDraft {
  const { style, wood } = decodeChairParameters(edits);
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    expectedRevision: 0,
    commandId,
    context,
    scope: { ...scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: subjects.map(({ role, entity }) => ({
      id: role,
      type: entity.id === owner ? type : actorType,
      reuse: "new",
    })),
    constraints: [
      {
        id: "construction",
        op: operation,
        strength: "hard",
        args: [{ ref: "chair" }, canonicalJson({ style, wood })],
      },
    ],
  };
}
function choice(ir: GenerationIR): SeatChoice {
  const e = ir.constraints[0]?.expression;
  const args = e?.kind === "call" ? e.args[1] : undefined;
  if (ir.expectedRevision !== 0 || args?.kind !== "literal" || typeof args.value !== "string")
    throw new ContractFault("InvalidRequirement", "/constraints", "Missing chair assignment");
  const { style, wood } = decodeChairParameters(decodeStrictJson(args.value));
  return { style, wood };
}

/** Use ordinary provider inputs. Repeat the complete admitted demand at the
 * independent verifier and cold boundary, not at every interaction tick. */
async function inspect(
  kit: Awaited<ReturnType<typeof install>>,
  head: WorldHead,
  ir: GenerationIR,
  signal: AbortSignal,
) {
  const edits = choice(ir);
  const admitted = await new GenerationGateway(kit.metadata, authority(head)).admit(
    canonicalJson(draft(head, edits, ir.commandId)),
  );
  if (admitted.kind !== "Admitted" || canonicalJson(admitted.ir) !== canonicalJson(ir)) return;
  const provider = new JoineryChairProvider(kit.packageDigest);
  const token: ProviderJobToken = {
    world: head.world,
    timeline: head.timeline,
    revision: head.revision,
    writerEpoch: head.writerEpoch,
    session: ir.commandId,
    branch: parseLocalId("main", ""),
    job: parseLocalId("seat", ""),
  };
  const budget = { triangles: 12000, bytes: 2 * 1024 * 1024, work: 128 };
  const result = await provider.prepare(
    {
      params: decodeChairParameters(edits),
      frame: scope.frame,
      scope,
      seed: head.seed,
      catalog: head.catalog,
      dependencyFingerprint: await canonicalHash([
        "seating.v1",
        crew,
        scope,
        pose,
        floor,
        joinerySeat,
      ]),
      feature: "interior/seating/chair",
      reads: [],
      budget,
      token,
    },
    { signal },
  );
  if (result.kind !== "Witness") return;
  const prepared = result.value;
  const levels = [];
  for (const { level } of prepared.construction.lods) {
    const built = provider.build({ prepared, token, budget, level }, { signal });
    if (built.kind !== "Witness") return;
    levels.push(built.value);
  }
  const binding: AssetBinding = {
    schemaVersion: 1,
    owner,
    frame: scope.frame,
    pose,
    recipe: prepared,
  };
  const address = {
    owner,
    occurrencePath: edits.style === "upholstered" ? ["seat", "seatPad"] : ["seat"],
    controlId: "sit",
  };
  const reference = { prepared, levels, scope, floor };
  const port = resolveRestPort(binding, address, joinerySeat, reference, signal);
  if (!port || !clearRestLanes(port, reference, crew)) return;
  const base = buildFiniteLayoutProposal({ roles: subjects, relations: [], reservations: [] });
  return {
    admission: { binding, reference, address, contract: joinerySeat, crew, relation, witness },
    proposal: { ...base, events: [...base.events, { kind: "Asset.Bind" as const, binding }] },
  };
}

async function capability(): Promise<InstalledLayoutCapability> {
  const kit = await installation();
  return {
    catalog: kit.metadata.lock,
    open(journal, tracing) {
      const source = journal.head();
      const protocol = new WorldProtocol(journal, kit.metadata, {
        generation: authority(source),
        canGenerate: source.parent === undefined,
        read: {
          world: source.world,
          timeline: source.timeline,
          ...context,
          entities: subjects.map((s) => s.entity.id),
          subjects: [],
          relations: [],
        },
      });
      const execution: GenerationExecution = {
        specialist: "interior:occupiableChair",
        authorize({ ir }, { head }) {
          choice(ir);
          if (head.revision !== 0 || ir.commandId.startsWith("resthost:"))
            throw new ContractFault(
              "InvalidRequirement",
              "/commandId",
              "Not a new seat installation",
            );
          return {
            world: head.world,
            timeline: head.timeline,
            continuity: context.continuity,
            genesisTypes: [actorType, type],
            subjectGenesis: [],
            destroyIds: [],
            roles: subjects.map((s) => s.role),
            assetBindings: [
              {
                owner,
                frame: scope.frame,
                provider: interior("joineryChair"),
                packageDigest: kit.packageDigest,
              },
            ],
          };
        },
        async solve({ ticket, snapshot, signal }) {
          const result = await inspect(kit, snapshot.head, ticket.ir, signal);
          return result
            ? { kind: "Candidate", proposal: result.proposal }
            : { kind: "Unresolved", reason: "RejectedAssignment" };
        },
        async verify(check, { ticket, snapshot, signal }) {
          if (
            snapshot.head.revision !== 0 ||
            check.before !== snapshot.view ||
            check.resultingCatalog !== kit.metadata.lock
          )
            return false;
          const result = await inspect(kit, snapshot.head, ticket.ir, signal);
          return (
            !!result &&
            canonicalAssetRecipe(check.proposal) === canonicalAssetRecipe(result.proposal)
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

async function restore(journal: WorldJournal, signal: AbortSignal) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const kit = await installation(),
    birth = journal.birthBatch(owner),
    binding = view.asset(owner);
  if (
    !binding ||
    !birth ||
    birth.revision !== 1 ||
    !journal.admittedBatch(birth) ||
    head.catalog !== kit.metadata.lock ||
    birth.world !== head.world ||
    birth.catalog !== head.catalog ||
    birth.outcome.commandId.startsWith("resthost:") ||
    !("parameters" in binding.recipe)
  )
    return;
  try {
    const basis = {
      ...head,
      timeline: birth.timeline,
      writerEpoch: birth.writerEpoch,
      revision: 0,
    };
    const { style, wood } = decodeChairParameters(binding.recipe.parameters);
    const review = await new GenerationGateway(kit.metadata, authority(basis)).admit(
      canonicalJson(draft(basis, { style, wood }, birth.outcome.commandId)),
    );
    if (review.kind !== "Admitted" || review.hash !== birth.outcome.hash) return;
    const checked = await inspect(kit, basis, review.ir, signal);
    if (
      !checked ||
      canonicalAssetRecipe(birth.events) !== canonicalAssetRecipe(checked.proposal.events) ||
      canonicalJson(birth.outcome.bindings) !== canonicalJson(checked.proposal.bindings) ||
      journal.head() !== head
    )
      return;
    const runtime = await restoreRestRuntime(journal, { ...checked.admission, binding }, signal);
    if (!runtime || journal.head() !== head) return;
    return { ...checked.admission.reference, binding, runtime };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ContractFault || error instanceof TypeError || error instanceof RangeError)
      return;
    throw error;
  }
}
export const joinerySeatScenario = Object.freeze({
  installation,
  authority,
  draft,
  // Read the requested edits for review; only full re-admission proves the draft.
  demand: choice,
  capability,
  restore,
});
