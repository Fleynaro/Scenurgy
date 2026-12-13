import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  loadCatalog,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { captureRoleSnapshot } from "@scenurgy/solver";
import type { RoleScope } from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";
import type { Telemetry } from "@scenurgy/telemetry";
import type { ComputePool } from "../compute/compute-pool";
import type { LogicalAuthority } from "../compute/logic/logic-input";
import { runWorkerLogical } from "../compute/logic/logical-client";

/** Browser observations from real worker solving, without advertising scene generation. */
export interface LogicalProbeReport {
  /** Actual chosen stable identity. */ readonly binding: string;
  /** Worker operation span, proved to share the parent trace by transport decoding. */ readonly workerSpanId: string;
  /** The contradictory request received a solver refutation. */ readonly contradiction: "Refuted";
}

/** @param value - Fixture ID. @returns The same durable value used in journal and request. */
const id = (value: string) => parseDurableId(value, "");

/**
 * Exercise the same worker and journal used by the engine through a bounded
 * offline fixture. The two tasks distinguish an actual search from an echo
 * and the invalid pin check tests recovery on the retained worker realm.
 * @param pool - Existing shared compute realm already used by the probe.
 * @param telemetry - Main trace facade for explicit cross-realm correlation.
 * @param signal - Reference page lifecycle.
 * @returns Logical evidence independent of Babylon or the current viewport.
 */
export async function runLogicalProbe(
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<LogicalProbeReport> {
  const manifest = {
    schemaVersion: 1,
    namespace: "core",
    version: "1.0.0",
    dependencies: [],
    symbols: [
      { id: "core:setting", kind: "setting", label: "In-memory reference setting" },
      { id: "core:Site", kind: "type", label: "Site" },
      ...["eq", "distinct"].map((name) => ({
        id: "core:" + name,
        kind: "operation",
        label: name,
        signature: {
          args: [{ kind: "entity" }, { kind: "entity" }],
          result: { kind: "boolean" },
        },
      })),
    ],
  };
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const text = canonicalJson(manifest);
  const catalog = await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(text)),
  });
  signal.throwIfAborted();
  const world = id("fixture:world"),
    timeline = id("fixture:timeline"),
    continuity = id("fixture:story");
  const a = id("site:alpha"),
    b = id("site:beta");
  const seed = parseWorldSeed(1729);
  const journal = new WorldJournal({
    world,
    timeline,
    catalog: catalog.lock,
    seed,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  const initial = journal.begin(
    {
      world,
      timeline,
      catalog: catalog.lock,
      commandId: id("cmd:fixture"),
      hash: await canonicalHash([a, b]),
    },
    {
      world,
      timeline,
      continuity,
      genesisTypes: ["core:Site"],
      subjectGenesis: [],
      destroyIds: [],
      roles: [],
    },
  );
  if (initial.kind !== "Attempt") throw new Error("Expected fixture write");
  journal.commit(
    await journal.prepare(
      initial.attempt,
      {
        bindings: {},
        events: [
          { kind: "Entity.Genesis", entity: { id: a, types: ["core:Site"] } },
          { kind: "Entity.Genesis", entity: { id: b, types: ["core:Site"] } },
        ],
      },
      (candidate) =>
        candidate.after.entity(a)?.status === "live" &&
        candidate.after.entity(b)?.status === "live",
    ),
  );
  const { head, view } = journal.snapshot();
  const authority: LogicalAuthority = {
    context: { setting: "core:setting", continuity },
    scope: { frame: id("fixture:frame"), min: [-1, -1, -1], max: [1, 1, 1] },
    allowPartial: false,
  };
  const gateway = new GenerationGateway(catalog, {
    ...authority,
    world,
    timeline,
    seed,
    catalogId: catalog.lock,
  });
  const scopes: readonly RoleScope[] = [
    { role: "candidate", existing: [a, b], existingComplete: true, fresh: [], freshComplete: true },
    { role: "reference", existing: [b], existingComplete: true, fresh: [], freshComplete: true },
  ];
  const args = [{ ref: "candidate" }, { ref: "reference" }] as const;
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    world,
    timeline,
    catalog: catalog.lock,
    commandId: "cmd:logical",
    expectedRevision: head.revision,
    context: authority.context,
    scope: { ...authority.scope, unit: "m" },
    entities: [
      { id: "candidate", type: "core:Site", reuse: "existing-only" },
      { id: "reference", type: "core:Site", reuse: "existing-only" },
    ],
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    constraints: [{ id: "matches", op: "core:eq", args }],
  };
  /** @param request - Typed fixture before normalization. @returns Original bytes, hash and immutable read slice. */
  async function capture(request: GenerationDraft) {
    const raw = canonicalJson(request);
    const admitted = await gateway.admit(raw);
    if (admitted.kind !== "Admitted") throw new Error("Expected admitted worker fixture");
    return {
      request: raw,
      hash: admitted.hash,
      snapshot: captureRoleSnapshot(admitted.ir, head, view, scopes),
      scopes,
      authority,
      manifests: [{ pin, text }],
    };
  }
  const valid = await capture(draft);
  const acceptable = await runWorkerLogical(pool, telemetry, valid, signal);
  if (acceptable.result.kind !== "Witness" || acceptable.result.assignment.candidate !== b)
    throw new Error("Logical worker returned unexpected candidate");
  let rejected = false;
  try {
    await runWorkerLogical(pool, telemetry, { ...valid, hash: "0".repeat(64) }, signal);
  } catch {
    rejected = true;
  }
  signal.throwIfAborted();
  if (!rejected) throw new Error("Logical worker accepted a foreign request hash");
  const impossible = await capture({
    ...draft,
    commandId: "cmd:contradiction",
    constraints: [...draft.constraints, { id: "differs", op: "core:distinct", args }],
  });
  const denial = await runWorkerLogical(pool, telemetry, impossible, signal);
  if (denial.result.kind !== "Refuted")
    throw new Error("Logical worker missed fixture contradiction");
  return {
    binding: acceptable.result.assignment.candidate,
    workerSpanId: acceptable.spanId,
    contradiction: denial.result.kind,
  };
}
