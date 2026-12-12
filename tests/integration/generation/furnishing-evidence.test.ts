import { expect, it } from "vitest";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import {
  linkAssetProvider,
  rotateVector,
  sealAssetRecipe,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import {
  floorPolicy as p,
  decodeTableParameters,
  JoineryTableProvider,
} from "@scenurgy/interior-pack";
import type { AssetProviderPack, BuiltAsset, ProviderJobToken } from "@scenurgy/asset-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { bundledAssetPacks } from "../../../apps/client/assets/committed/installed-packs";
import { isAssetViewWork } from "../../../apps/client/assets/committed/asset-view-protocol";
import { executeAssetView } from "../../../apps/client/assets/committed/asset-view-worker";
import { decodeAssetPreview } from "../../../apps/client/assets/preview/asset-preview-protocol";
import type { AssetPreviewReply } from "../../../apps/client/assets/preview/asset-preview-protocol";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { materializeWorldAssetView } from "../../../apps/client/world/world-asset-view";
import { executeStaticAsset } from "../../../apps/client/assets/committed/static-asset-worker";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import type { FloorManifest, FloorOperations } from "@scenurgy/interior-pack/specialists";
import {
  extendFurnishing,
  installedFurnishing,
  furnishingCapability,
  furnishingGeneration,
  restoreFurnishing,
  useScope,
} from "@scenurgy/interior-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { floorFixture } from "./floor-fixture";

const stop = new AbortController().signal;
const owner = (name: string) => parseDurableId("layout:" + name, "");
const fresh = (id: string, type: string) => ({ id, type, reuse: "new" as const });
const pair = (id: string, op: string, a: string, b: string) =>
  author.require(id, op, author.ref(a), author.ref(b));
const deskType = "guild:Display";
const deskProvider = parseSymbol("guild:counter", "");

/** A separately linked surface with ordinary real joinery geometry and its own native recipe.
 * @param variant - Changes the actual construction, or only the claimed functional interface.
 * @returns A production floor host with independently recorded maximum slab vertex height. */
async function surfaceFixture(variant: "high" | "buried" | "absent" | "offset" | "collider") {
  const stock = await installedFurnishing();
  const manifest: FloorManifest = {
    namespace: "guild",
    version: "1.0.0",
    schemaVersion: 1,
    dependencies: [stock.pin],
    symbols: [
      { kind: "type", id: deskType, label: "Display surface", parents: [p.surface] },
      { kind: "provider", id: deskProvider, label: "Display joinery", outputs: [deskType] },
    ],
  };
  const edition = await extendFurnishing([manifest]);
  const pin = edition.metadata.packPin("guild");
  if (!pin) throw Error("Missing fixture pin");
  const parameters = {
    ...decodeTableParameters({}),
    ...(variant === "high" && { surfaceHeight: 2.2 }),
  };
  let highest = -Infinity;
  let visual: BuiltAsset["geometry"] | undefined;
  const link = linkAssetProvider({
    pin,
    id: deskProvider,
    params: () => parameters,
    prepared: (recipe) => {
      if (!("trim" in recipe) || typeof recipe.trim !== "number")
        throw Error("Missing display stock");
      return { ...recipe, parameters, trim: recipe.trim };
    },
    create: () => {
      const source = new JoineryTableProvider(pin.digest);
      return {
        async prepare(input, control) {
          const out = await source.prepare(input, control);
          if (out.kind !== "Witness") return out;
          const {
            construction,
            packageDigest,
            catalog,
            dependencyFingerprint,
            recipeVersion,
            trim,
          } = out.value;
          const supports = construction.supports.map((port) => {
            if (port.mode !== "supports") return port;
            if (variant === "absent")
              return { ...port, contract: parseSymbol("interior:tabletopPlacement", "") };
            if (variant === "offset") {
              // A real usable patch confined to the far edge of the physical slab.
              const z = -parameters.depth / 2;
              return {
                ...port,
                clearance: { min: [-0.15, 0, z + 0.04], max: [0.15, 0.2, z + 0.17] } as const,
              };
            }
            if (variant !== "buried") return port;
            const [x, y, z] = port.pose.position;
            return { ...port, pose: { ...port.pose, position: [x, y - 0.012, z] as const } };
          });
          // The independent provider can legitimately prepare another
          // sealed recipe; its visual code and support ports are unchanged.
          const colliders = construction.colliders.map((collider) =>
            variant === "collider" &&
            collider.response === "solid" &&
            collider.part === supports.find((port) => port.mode === "requiresSupport")?.part
              ? { ...collider, pose: { ...collider.pose, position: [0, -0.035, 0] as const } }
              : collider,
          );
          return {
            kind: "Witness",
            value: await sealAssetRecipe({
              packageDigest,
              catalog,
              dependencyFingerprint,
              recipeVersion,
              trim,
              parameters,
              provider: deskProvider,
              construction: { ...construction, supports, colliders },
            }),
          };
        },
        build(input, control) {
          const built = source.build(input, control);
          if (built.kind === "Witness") {
            visual ??= built.value.geometry;
            const slab = built.value.geometry.find((batch) => batch.id === "top.mesh");
            if (!slab) throw Error("Missing measured slab");
            for (let n = 1; n < slab.positions.length; n += 3)
              highest = Math.max(highest, slab.positions[n] ?? -Infinity);
          }
          return built;
        },
      };
    },
  });
  const world = await floorFixture(edition, [link]);
  const pack: AssetProviderPack = { current: { manifest, link: () => [link] } };
  return { ...world, edition, pack, highest: () => highest, visual: () => visual };
}

/** @param journal - Committed world. @param station - Independent durable station name.
 * @returns Measured relation endpoints after F11. */
function seats(journal: WorldJournal, station: string) {
  return journal
    .read()
    .relations(owner(station), p.assigned, "out", undefined, 8)
    .map((r) => r.to);
}

it.each([
  ["high", "RejectedAssignment"],
  ["buried", "RejectedAssignment"],
  ["absent", "IncompleteContext"],
] as const)(
  "rejects a pinned %s surface using its actual functional part and publishes no speculative stock",
  async (variant, reason) => {
    const { journal, operations, base, edition, highest } = await surfaceFixture(variant);
    const host = await furnishingGeneration(journal, operations, { edition });
    const result = await host.handle(
      {
        ...base,
        entities: [fresh("display", deskType)],
        constraints: [author.require("work", p.seatedUse, author.ref("display"))],
      },
      stop,
    );
    expect(result).toEqual({ kind: "Unresolved", reason });
    expect(highest()).toBeCloseTo(
      variant === "high" ? 2.2 : decodeTableParameters({}).surfaceHeight,
      6,
    );
    expect(journal.batches(undefined, 8)).toEqual([]);
    expect(journal.commandReceipts(undefined, 8)).toEqual([]);
  },
);

it("rejects a sunken solid in the installed floor worker before publishing unchanged visual stock", async () => {
  const visual = [];
  for (const variant of ["offset", "collider"] as const) {
    const fixture = await surfaceFixture(variant);
    const { journal, genesis, edition, pack, operations, base } = fixture;
    const packs = [...bundledAssetPacks, pack];
    const telemetry = new Telemetry("test.primitive-placement", false);
    const observed: string[] = [];
    const measure: FloorOperations["measure"] = async (job, signal) => {
      const { result } = await executeStaticAsset(
        {
          kind: "asset.static",
          version: 1,
          trace: {},
          packet: new TextEncoder().encode(
            canonicalJson({
              ...job,
              manifests: edition.manifests,
              setting: p.setting,
            }),
          ).buffer,
        },
        telemetry,
        signal,
        packs,
      );
      if (job.provider === deskProvider && result.kind !== "Witness") observed.push(result.reason);
      return result;
    };
    try {
      const host = new InstalledLayoutRegistry([
        furnishingCapability(edition, { ...operations, measure }),
      ]);
      const unchanged = journal.snapshot();
      const result = await host.handle(
        journal,
        canonicalJson({
          ...base,
          entities: [fresh("oddCorner", deskType)],
          constraints: [author.require("work", p.seatedUse, author.ref("oddCorner"))],
        }),
        stop,
      );
      if (variant === "collider") {
        expect(result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
        expect(observed).toContain("FloorPenetration");
        expect(journal.batches(undefined, 2)).toEqual([]);
        expect(journal.commandReceipts(undefined, 2)).toEqual([]);
        expect(journal.head()).toBe(unchanged.head);
        expect(journal.read()).toBe(unchanged.view);
      } else {
        expect(result).toMatchObject({ kind: "Committed" });
        expect(journal.batches(undefined, 2)).toHaveLength(1);
        const cold = WorldJournal.recover(
          genesis,
          structuredClone(journal.captureRootCheckpoint()),
        );
        expect(
          await restoreFurnishing(cold, { ...operations, measure }, stop, edition),
        ).toHaveLength(2);
      }
      const actual = fixture.visual();
      if (!actual?.length) throw Error("The altered provider must emit real geometry");
      visual.push(actual);
    } finally {
      await telemetry.shutdown();
    }
  }
  expect(visual[1]).toEqual(visual[0]);
});

it("retries two named surfaces after rejecting the first one's 2.2 m use, preserving both exact stocks and one seat across recovery", async () => {
  const { journal, operations, base, edition, genesis, highest } = await surfaceFixture("high");
  const draft = {
    ...base,
    entities: [fresh("zLow", p.station), fresh("aHigh", deskType)],
    constraints: [author.require("activity", p.seatedWork)],
  };
  const bounded = await furnishingGeneration(journal, operations, { edition, maxBranches: 1 });
  expect(await bounded.handle(draft, stop)).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.head().revision).toBe(0);
  const reports: GenerationEvidence[] = [];
  const host = await furnishingGeneration(journal, operations, {
    edition,
    inspect: (report) => {
      reports.push(report);
    },
  });
  expect(await host.handle(draft, stop)).toMatchObject({ kind: "Committed" });
  expect(reports).toHaveLength(1);
  expect(
    reports[0]?.expanded?.ir.constraints.find(
      ({ expression }) => expression.kind === "call" && expression.op === p.assigned,
    )?.expression,
  ).toMatchObject({ args: [{ ref: "zLow" }, {}] });
  expect(reports[0]?.entities.some((entity) => entity.role === "aHigh")).toBe(true);
  expect(
    reports[0]?.effects.every(
      (effect) => effect.roles.includes("zLow") && !effect.roles.includes("aHigh"),
    ),
  ).toBe(true);
  expect(highest()).toBeCloseTo(2.2, 6);
  expect(seats(journal, "aHigh")).toEqual([]);
  expect(seats(journal, "zLow")).toHaveLength(1);
  expect(journal.read().byType(p.member, undefined, 8)).toHaveLength(1);
  expect(journal.read().asset(owner("aHigh"))?.recipe.provider).toBe(deskProvider);
  const cold = WorldJournal.recover(genesis, {
    head: journal.head(),
    batches: journal.batches(undefined, 4),
    receipts: journal.commandReceipts(undefined, 4),
  });
  expect(await restoreFurnishing(cold, operations, stop, edition)).toHaveLength(3);
  await expect(
    restoreFurnishing(
      cold,
      {
        ...operations,
        measure: async (job, signal) => {
          const evidence = await operations.measure(job, signal);
          if (evidence.kind !== "Witness" || !job.placement.samples) return evidence;
          const { kind, bounds, contacts } = evidence.placement;
          const placement = { kind, bounds, contacts };
          return { ...evidence, placement };
        },
      },
      stop,
      edition,
    ),
  ).rejects.toThrow("IncompleteContext");
});

it("uses an available declared seat at the eight-owner ceiling and respects an existing directed reservation", async () => {
  const { journal, base, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const names = ["f", "a", "e", "c", "b", "d"];
  const draft = {
    ...base,
    entities: [
      ...names.map((name) => fresh(name, p.seating)),
      fresh("paint", p.station),
      fresh("draw", p.surface),
    ],
    constraints: [
      pair("reserved", p.assigned, "paint", "a"),
      author.require("use", p.seatedUse, author.ref("draw")),
    ],
  };
  expect(await host.handle(draft, stop)).toMatchObject({ kind: "Committed" });
  expect(journal.read().byType(p.member, undefined, 9)).toHaveLength(6);
  expect(seats(journal, "paint")).toEqual([owner("a")]);
  expect(seats(journal, "draw")).toHaveLength(1);
  expect(seats(journal, "draw")[0]).not.toBe(owner("a"));
  expect(names.map(owner)).toContain(seats(journal, "draw")[0]);
});

it("certifies two independently authorized reversals with a third ordinary user and reuses the exact station under new names", async () => {
  const { base, genesis, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const members = ["side", "back", "front"];
  const draft = {
    ...base,
    entities: [fresh("library", p.station), ...members.map((name) => fresh(name, p.member))],
    constraints: [
      ...members.map((name) => pair("seat." + name, p.assigned, "library", name)),
      pair("hard", p.away, "library", "side"),
    ],
    overrides: [
      {
        id: "reverse",
        rule: p.useRule,
        effect: "orientation",
        selector: { ref: "back" },
        replacement: pair("turn", p.away, "library", "back"),
      },
    ],
  };
  expect(await host.handle(draft, stop)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(genesis, {
    head: journal.head(),
    batches: journal.batches(undefined, 8),
    receipts: journal.commandReceipts(undefined, 8),
  });
  // The previous writer hashed just the closed edge list. Reconstruct those exact
  // certificates at identical poses: a reversed mesh cannot replace the missing grant.
  const legacyBatches = await Promise.all(
    journal.batches(undefined, 8).map(async (batch) => ({
      ...batch,
      events: await Promise.all(
        batch.events.map(async (event) => {
          if (event.kind !== "Scope.Close") return event;
          const { scope } = event.evidence;
          const members = journal
            .read()
            .relations(scope.owner, scope.relation, scope.direction, undefined, 8)
            .map((edge) => (scope.direction === "out" ? edge.to : edge.from))
            .sort();
          const witness = await canonicalHash([genesis.catalog, base.scope.frame, scope, members]);
          return { ...event, evidence: { scope, witness } };
        }),
      ),
    })),
  );
  const legacy = WorldJournal.recover(genesis, {
    head: journal.head(),
    batches: legacyBatches,
    receipts: journal.commandReceipts(undefined, 8),
  });
  expect(await restoreFurnishing(legacy, operations, stop)).toHaveLength(4);
  const old = await furnishingGeneration(legacy, operations);
  expect(
    await old.handle(
      {
        ...base,
        commandId: "check:legacy",
        entities: [{ id: "owner", type: p.station, reuse: "existing-only" }],
      },
      stop,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  for (const source of [journal, cold]) {
    const withoutPlacement = await furnishingGeneration(source, {
      ...operations,
      propose: () => {
        throw Error("occupied floor replanned");
      },
    });
    const query = {
      ...base,
      expectedRevision: 1,
      commandId: "check:bound",
      entities: [
        { id: "renamed", type: p.surface, reuse: "existing-only", worldRef: owner("library") },
      ],
    };
    const before = source.read();
    expect(await withoutPlacement.handle(query, stop)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, bindings: { renamed: owner("library") } },
    });
    expect(
      await withoutPlacement.handle(
        {
          ...base,
          commandId: "check:function",
          constraints: [author.require("job", p.seatedWork)],
        },
        stop,
      ),
    ).toMatchObject({ kind: "Committed" });
    const readAway = {
      id: "which",
      type: p.seating,
      reuse: "existing-only",
      worldRef: owner("back"),
    };
    const readPair = { ...query, entities: [...query.entities, readAway] };
    expect(
      await withoutPlacement.handle(
        {
          ...readPair,
          commandId: "check:away",
          constraints: [pair("away", p.away, "renamed", "which")],
        },
        stop,
      ),
    ).toMatchObject({ kind: "Committed" });
    expect(
      await withoutPlacement.handle(
        {
          ...readPair,
          commandId: "check:wrong",
          constraints: [pair("toward", p.toward, "renamed", "which")],
        },
        stop,
      ),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(source.read()).toBe(before);
    expect(source.batches(undefined, 8)).toHaveLength(1);
    expect(source.head().revision).toBe(1);
  }
});

it.each([false, true])(
  "uses the directed branch for guards and independently evaluates duplicate service predicates, reverse=%s",
  async (reverse) => {
    const { base, journal, operations } = await floorFixture();
    const host = await furnishingGeneration(journal, operations);
    const desk = author.ref("owner"),
      member = author.variable("occupant");
    const request: GenerationDraft = {
      ...base,
      entities: [fresh("guest", p.seating), fresh("owner", p.surface)],
      constraints: [
        pair("connected", p.assigned, "owner", "guest"),
        author.require("activity", p.seatedUse, desk),
        pair("clear", p.clear, "owner", "guest"),
        pair("use", p.needs, "owner", "guest"),
      ],
      rules: [
        {
          id: "local:grain",
          match: { type: p.seating, as: "occupant", within: { ref: "owner" }, via: p.assigned },
          guard: { op: p.assigned, args: reverse ? [member, desk] : [desk, member] },
          derive: [
            author.require("wood", p.wood, member, "walnut"),
            author.require("direct", p.clear, desk, member),
          ],
        },
      ],
    };
    expect(
      await host.handle(
        {
          ...request,
          commandId: "check:reverse",
          constraints: [...request.constraints, pair("wrong", p.clear, "guest", "owner")],
        },
        stop,
      ),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.batches(undefined, 8)).toHaveLength(0);
    expect(await host.handle(request, stop)).toMatchObject({ kind: "Committed" });
    expect(journal.read().asset(owner("guest"))?.recipe).toMatchObject({
      parameters: { wood: reverse ? "oak" : "walnut" },
    });
  },
);

it("publishes independent stock and checks its actual near and far appearance against the live and cold World binding", async () => {
  const { base, genesis, journal, operations, pack } = await surfaceFixture("offset");
  const packs = [...bundledAssetPacks, pack];
  const edition = await installPlayerFloor(packs);
  expect(edition.metadata.lock).toBe(base.catalog);
  const wrong = {
    ...pack,
    current: {
      ...pack.current,
      manifest: {
        ...pack.current.manifest,
        symbols: pack.current.manifest.symbols.map((row) => ({ ...row, label: "changed" })),
      },
    },
  };
  for (const installed of [bundledAssetPacks, [...bundledAssetPacks, wrong]]) {
    const registry = await linkWorkerAssetRegistry(edition.metadata, stop, installed);
    expect(registry.discover(deskType, { setting: p.setting })).toMatchObject([
      { availability: "Unlinked" },
    ]);
  }
  await expect(linkWorkerAssetRegistry(edition.metadata, stop, [...packs, pack])).rejects.toThrow(
    "Duplicate executable",
  );
  const telemetry = new Telemetry("test.pack-ports", false);
  const packet = (data: unknown) => new TextEncoder().encode(canonicalJson(data)).buffer;
  let token: ProviderJobToken | undefined;
  const measure: FloorOperations["measure"] = async (job, signal) => {
    if (job.provider === deskProvider) token = job.operation.token;
    return (
      await executeStaticAsset(
        {
          kind: "asset.static",
          version: 1,
          trace: {},
          packet: packet({
            ...job,
            setting: p.setting,
            manifests: edition.manifests,
          }),
        },
        telemetry,
        signal,
        packs,
      )
    ).result;
  };
  try {
    let proposals = 0;
    const host = new InstalledLayoutRegistry([
      furnishingCapability(edition, {
        measure,
        propose: (...args) => {
          proposals++;
          return operations.propose(...args);
        },
      }),
    ]);
    const wire = canonicalJson({
      ...base,
      entities: [fresh("fixture", deskType)],
      constraints: [author.require("work", p.seatedUse, author.ref("fixture"))],
    });
    // Same address and seed, but the recipient has no guild pack. The command
    // names the installed edition and still cannot select this session's worker.
    const other = (await floorFixture()).journal;
    const before = other.read();
    expect(await host.handle(other, wire, stop)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(other.read()).toBe(before);
    expect(other.batches(undefined, 1)).toEqual([]);
    expect(proposals).toBe(0);
    expect(token).toBeUndefined();
    expect(await host.handle(journal, wire, stop)).toMatchObject({ kind: "Committed" });
    expect(proposals).toBe(1);
    const station = journal.read().asset(owner("fixture"));
    const seat = seats(journal, "fixture")[0];
    const member = seat && journal.read().asset(seat);
    if (!station || !member || !token) throw Error("Missing installed work pair");
    const { world, timeline, catalog, revision } = journal.head();
    const scope = useScope({ owner: owner("fixture"), type: deskType }, edition);
    const query = {
      schemaVersion: 1,
      op: "World.Query",
      world,
      timeline,
      catalog,
      revision,
      selector: { kind: "members", ...scope },
    };
    expect(await host.handle(journal, query, stop)).toMatchObject({
      kind: "Query",
      entities: [{ id: seat }],
      completeness: { kind: "closed" },
    });
    const reverse = { ...query, selector: { ...query.selector, direction: "in" } };
    await expect(host.handle(journal, reverse, stop)).rejects.toMatchObject({
      code: "Unauthorized",
    });
    expect(proposals).toBe(1);
    expect(journal.batches(undefined, 2)).toHaveLength(1);
    const [qx, qy, qz, qw] = station.pose.rotation;
    const x = member.pose.position[0] - station.pose.position[0],
      z = member.pose.position[2] - station.pose.position[2];
    expect(rotateVector([x, 0, z], [-qx, -qy, -qz, qw])[2]).toBeLessThan(-0.25);
    let rewrite: ((reply: AssetPreviewReply) => AssetPreviewReply) | undefined;
    let receive: ((reply: unknown) => void) | undefined;
    const pool = new ComputePool(() => ({
      listen: (onReply) => {
        receive = onReply;
      },
      send: (command, transfer) => {
        const job = structuredClone(command, { transfer: [...transfer] });
        if (job.kind !== "compute.run" || !isAssetViewWork(job.input)) return;
        // Real worker dispatch/build/batching; only the transport is local.
        void executeAssetView(job.input, telemetry, stop, packs)
          .then(({ output, transfer: buffers }) => {
            const geometry = rewrite ? rewrite(output.geometry) : output.geometry;
            receive?.(
              structuredClone(
                {
                  kind: "compute.completed",
                  version: 1,
                  id: job.id,
                  output: { ...output, geometry },
                },
                { transfer: buffers },
              ),
            );
          })
          .catch(() => {
            receive?.({ kind: "compute.failed", version: 1, id: job.id });
          });
      },
      dispose: () => {
        receive = undefined;
      },
    }));
    try {
      const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
      const demand = {
        owner: owner("fixture"),
        type: parseSymbol(deskType, ""),
        setting: p.setting,
        manifests: edition.manifests,
      };
      const liveNear = await materializeWorldAssetView(
        journal,
        { ...demand, level: 0 },
        pool,
        telemetry,
        stop,
      );
      const near = await materializeWorldAssetView(
        cold,
        { ...demand, level: 0 },
        pool,
        telemetry,
        stop,
      );
      const far = await materializeWorldAssetView(
        cold,
        { ...demand, level: 1 },
        pool,
        telemetry,
        stop,
      );
      expect(near.geometry.meshes).toEqual(liveNear.geometry.meshes);
      expect(near.geometry.triangles).toBeGreaterThan(far.geometry.triangles);
      expect(far.geometry.triangles).toBeGreaterThan(0);
      expect(near.geometry.digest).toBe(station.recipe.digest);
      expect(far.geometry.digest).toBe(station.recipe.digest);
      expect(member.recipe.provider).not.toBe(deskProvider);
      const stockType = cold.read().entity(member.owner)?.types[0];
      if (!stockType) throw Error("Missing other independently registered stock");
      await expect(
        materializeWorldAssetView(
          cold,
          {
            ...demand,
            owner: member.owner,
            type: parseSymbol(stockType, ""),
            level: 1,
          },
          pool,
          telemetry,
          stop,
        ),
      ).resolves.toMatchObject({
        geometry: { digest: member.recipe.digest },
      });

      const unchanged = cold.snapshot();
      const slots = validatePreparedAsset(station.recipe).construction.slots;
      let checkedByTransport = 0;
      for (const change of ["appearance", "part", "ports", "coverage"] as const) {
        rewrite = (geometry) => {
          const [face, ...others] = geometry.meshes.flatMap((mesh) => mesh.surfaces);
          if (!face) throw Error("Missing rendered surface");
          // Borrow actual, otherwise legal vocabulary. Geometry and request
          // fences are unchanged, and ordinary structural decoding passes.
          const different = slots.find((slot) => slot.appearance !== face.appearance);
          const differentPart = others.find((range) => range.part !== face.part);
          if (!different || !differentPart) throw Error("Need two real finish and part choices");
          const altered =
            change === "ports"
              ? {
                  ...geometry,
                  parts: geometry.parts.map((part) => ({ ...part, ports: [] })),
                }
              : {
                  ...geometry,
                  meshes: geometry.meshes.map((mesh) => ({
                    ...mesh,
                    surfaces: mesh.surfaces.map((range) => {
                      if (change === "coverage" && range.part === face.part) {
                        const { slot, appearance, part } = differentPart;
                        return { ...range, slot, appearance, part };
                      }
                      if (range.slot !== face.slot) return range;
                      return change === "appearance"
                        ? { ...range, appearance: different.appearance }
                        : { ...range, part: differentPart.part };
                    }),
                  })),
                };
          expect(altered.meshes.map((mesh) => mesh.positions)).toEqual(
            geometry.meshes.map((mesh) => mesh.positions),
          );
          expect(altered.meshes.map((mesh) => mesh.indices)).toEqual(
            geometry.meshes.map((mesh) => mesh.indices),
          );
          expect(decodeAssetPreview(altered, geometry.traceId).digest).toBe(station.recipe.digest);
          checkedByTransport++;
          return altered;
        };
        await expect(
          materializeWorldAssetView(cold, { ...demand, level: 1 }, pool, telemetry, stop),
        ).rejects.toThrow("Invalid compute result");
      }
      expect(checkedByTransport).toBe(4);
      expect(cold.head()).toBe(unchanged.head);
      expect(cold.read()).toBe(unchanged.view);
      rewrite = undefined;
      expect(
        (await materializeWorldAssetView(cold, { ...demand, level: 1 }, pool, telemetry, stop))
          .geometry,
      ).toMatchObject({ meshes: far.geometry.meshes, digest: far.geometry.digest });
      expect(await restoreFurnishing(cold, { ...operations, measure }, stop, edition)).toHaveLength(
        2,
      );
    } finally {
      pool.dispose();
    }
  } finally {
    await telemetry.shutdown();
  }
});

it("binds one of seven named seats when the eighth owner has only an abstract seated-use root", async () => {
  const { journal, operations, base } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const names = ["kiwi", "iris", "lilac", "elm", "maple", "pine", "oak"];
  expect(
    await host.handle(
      {
        ...base,
        entities: [...names.map((name) => fresh(name, p.member)), fresh("shop", p.station)],
        constraints: [author.require("act", p.seatedUse, author.ref("shop"))],
      },
      stop,
    ),
  ).toMatchObject({ kind: "Committed" });
  expect(journal.read().byType(p.member, undefined, 8)).toHaveLength(7);
  expect(seats(journal, "shop")).toHaveLength(1);
  expect(names.map(owner)).toContain(seats(journal, "shop")[0]);
});

it("retries an abstract surface after its first registered provider exceeds seated height", async () => {
  const { base, journal, operations, edition, highest } = await surfaceFixture("high");
  const host = await furnishingGeneration(journal, operations, { edition });
  const result = await host.handle(
    { ...base, constraints: [author.require("equip", p.seatedWork)] },
    stop,
  );
  expect(result).toMatchObject({ kind: "Committed" });
  expect(highest()).toBeCloseTo(2.2, 6);
  expect(journal.read().byType(deskType, undefined, 8)).toHaveLength(0);
  expect(journal.read().byType(p.station, undefined, 8)).toHaveLength(1);
  expect(journal.read().byType(p.member, undefined, 8)).toHaveLength(1);
  expect(journal.batches(undefined, 8)).toHaveLength(1);
});
