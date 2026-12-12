import { expect, it } from "vitest";
import { author, canonicalJson, canonicalHash } from "@scenurgy/contracts";
import { defineRule, ensureExists, entity, require } from "@scenurgy/rule-sdk";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import type {
  GenerationPack,
  MeasuredPredicate,
  SemanticContribution,
} from "@scenurgy/generation/installation";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import interior from "@scenurgy/interior-pack/manifest";
import {
  floorContext,
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planFloor } from "../../../apps/client/assets/committed/floor-work";
import { runStaticAsset } from "../../../apps/client/assets/committed/static-asset-client";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { worker } from "../perception/floor-worker";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider } from "./reading-settle";

const source = "tests/integration/generation/furnishing-cross-pack.test.ts";
const setting = floorContext.setting;
const writing = "folio:writing";
const unary = (id: string) =>
  ({
    id,
    kind: "operation",
    label: id,
    signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
  }) as const;

/** @param missing - A separately versioned implementation without the required height reading.
 * @returns Two policy authors, each deriving a different role. Only the second knows seating. */
async function policies(missing = false) {
  const stock = await installedFurnishing();
  const layout = stock.metadata.packPin("layout");
  if (!layout) throw Error("Missing floor policy");
  const readings: { provider: string; height: number }[] = [];
  const desks: string[] = [];
  const original = entity("original", p.station, { operation: "folio:pair" });
  const other = ensureExists("folio:copy", p.station, { owner: original, reuse: "new" });
  const folio: SemanticContribution = {
    namespace: "folio",
    pack: "Parallel manuscripts",
    version: "1.0.0",
    source,
    dependencies: [stock.pin],
    rules: [
      defineRule({
        id: "folio:duplicate",
        name: "Set up a copy desk",
        source,
        description: "Set up a second writing surface in the same room as the source manuscript.",
        match: original,
        then: [other, require("work", writing, other)],
      }),
    ],
    predicates: [
      {
        symbol: unary("folio:pair"),
        version: "1",
        evaluate(_, read) {
          const original = read(0);
          return original && original.measured.max[1] > 0.5;
        },
      },
      {
        symbol: unary(writing),
        version: "1",
        requiresType: p.surface,
        evaluate(_, read) {
          const desk = read(0);
          if (!desk) return;
          desks.push(desk.type);
          return desk.measured.max[1] > 0.5;
        },
      },
    ],
  };
  const producer: GenerationPack = { id: "folio", semantics: () => Promise.resolve([folio]) };
  const consumer: GenerationPack = {
    id: "scribe",
    requires: ["folio"],
    semantics(_, dependencies) {
      const pin = dependencies.get("folio")?.[0];
      if (!pin) return Promise.reject(Error("Missing producer"));
      const desk = entity("desk", p.surface, { requestedBy: writing });
      const seat = ensureExists("scribe:perch", p.seating, {
        owner: desk,
        via: p.assigned,
        reuse: "new",
      });
      return Promise.resolve<readonly SemanticContribution[]>([
        {
          namespace: "scribe",
          pack: "Copyists",
          version: "1.0.0",
          source,
          dependencies: [stock.pin, layout, pin],
          rules: [
            defineRule({
              id: "scribe:equip",
              name: "Reserve a low seat",
              source,
              description: "Only assigned seats below the shelf fit this work surface.",
              match: desk,
              then: [
                seat,
                require("pair", p.assigned, desk, seat),
                require("fit", "scribe:fits", seat),
              ],
            }),
          ],
          predicates: [
            {
              symbol: unary("scribe:fits"),
              version: missing ? "unavailable" : "1",
              evaluate(_, read) {
                const seat = read(0);
                if (!seat) return;
                const height = seat.measured.max[1] - seat.measured.min[1];
                readings.push({ provider: seat.provider, height });
                return missing ? undefined : height <= 1;
              },
            },
          ],
        },
      ]);
    },
  };
  return { stock, producer, consumer, readings, desks, folio };
}

it.each(["success", "budget", "missing"] as const)(
  "feeds a newly requested interface into another pack in one occupied worker attempt: %s",
  async (mode) => {
    const { stock, consumer, producer, readings, desks } = await policies(mode === "missing");
    const guild: GenerationPack = {
      id: "guild",
      assets: () => Promise.resolve(settlePack(stock.pin)),
    };
    const registry = installGenerationPacks([consumer, interior, guild, producer]);
    const packs = await registry.assets();
    const edition = await installPlayerFloor(packs, await registry.semantics(setting));
    const { base, journal, genesis } = await floorFixture(edition);
    const signal = new AbortController().signal;
    const telemetry = new Telemetry("test.cross-pack", false);
    const span = telemetry.start("test.chain");
    const trace = telemetry.inject(span);
    const pool = worker(telemetry, signal, packs);
    const reports: GenerationEvidence[] = [];
    const operations: FloorOperations = {
      propose: (plan, stop) => planFloor(pool, plan, telemetry, trace, stop),
      measure: (job, stop) =>
        runStaticAsset(
          pool,
          { ...job, setting, manifests: edition.manifests },
          telemetry,
          stop,
          trace,
        ),
    };
    try {
      const host = new InstalledLayoutRegistry([
        furnishingCapability(edition, operations, {
          maxBranches: mode === "budget" ? 1 : 2,
          inspect: (report) => {
            reports.push(report);
          },
        }),
      ]);
      // Both explicitly requested desks are concrete Tables. Neither is an
      // exact WorkSurface declaration that would activate the consumer alone.
      const first = await host.handle(
        journal,
        canonicalJson({
          ...base,
          entities: [{ id: "archive", type: p.station, reuse: "new" }],
          scope: { ...base.scope, min: [-3.8, 0, -3.8], max: [-0.2, 2, 3.8] },
        }),
        signal,
      );
      if (first.kind !== "Committed") throw Error(canonicalJson(first));
      const archive = first.outcome.bindings.archive;
      if (!archive) throw Error("Missing prior desk");
      expect(reports[0]?.entities).toHaveLength(1);
      expect(readings).toEqual([]);
      reports.length = 0;
      const prefix = journal.captureRootCheckpoint();
      const before = journal.read();

      // No seat, secondary desk, relation, or provider choice in the authored command.
      const outcome = await host.handle(
        journal,
        canonicalJson({
          ...base,
          commandId: "copy:add",
          expectedRevision: 1,
          entities: [{ id: "primary", type: p.station, reuse: "new" }],
          constraints: [author.require("copy", "folio:pair", author.ref("primary"))],
          scope: { ...base.scope, min: [0.2, 0, -3.8], max: [3.8, 2, 3.8] },
        }),
        signal,
      );
      expect(readings[0]?.provider).toBe(settleProvider);
      expect(readings[0]?.height).toBeGreaterThan(1);
      const chair = "interior:joineryChair";
      const shorter = readings.filter((r) => r.provider === chair && r.height < 1);
      if (mode !== "success") {
        expect(outcome).toEqual({
          kind: "Unresolved",
          reason: mode === "budget" ? "BudgetExceeded" : "IncompleteContext",
        });
        expect(shorter.length > 0).toBe(mode === "missing");
        expect(journal.read()).toBe(before);
        // A failed command may reserve a retry claim; it cannot publish a delta or receipt.
        expect(journal.head()).toEqual(prefix.head);
        expect(journal.commandReceipts(undefined, 3)).toEqual(prefix.receipts);
        expect(journal.batches(undefined, 3)).toEqual(prefix.batches);
        expect(reports).toEqual([]);
        return;
      }
      if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
      expect(shorter.length).toBeGreaterThanOrEqual(2);
      expect(desks.length).toBeGreaterThanOrEqual(2);
      expect(new Set(desks)).toEqual(new Set([p.station]));
      expect(reports).toHaveLength(1);
      const graph = reports[0]?.expanded;
      if (!graph) throw Error("Missing verified closure");
      const derived = (rule: string) => {
        const rows = graph.provenance.filter(
          (r) => r.kind === "role" && r.supports.some((s) => s.rule === rule),
        );
        expect(rows).toHaveLength(1);
        const role = rows[0]?.id;
        const owner = role && outcome.outcome.bindings[role];
        if (!owner) throw Error("No grounded role for " + rule);
        return { owner, role, support: rows[0]?.supports.find((s) => s.rule === rule) };
      };
      const { owner: copy, role } = derived("folio:duplicate");
      const { owner: member, support } = derived("scribe:equip");
      const marker = graph.ir.constraints.find(
        (c) => c.expression.kind === "call" && c.expression.op === writing,
      );
      if (!marker) throw Error("Missing writing demand");
      expect(support).toMatchObject({
        source: { kind: "role", id: role },
        via: { kind: "constraint", id: marker.id },
      });
      const current = journal.read();
      expect(current.asset(archive)).toBe(before.asset(archive));
      expect(copy).not.toBe(outcome.outcome.bindings.primary);
      expect(current.asset(member)?.recipe.provider).toBe(chair);
      expect(current.relations(copy, p.assigned, "out", undefined, 8).map((e) => e.to)).toEqual([
        member,
      ]);
      expect(journal.batches(undefined, 3)).toHaveLength(2);
      expect(journal.commandReceipts(undefined, 3)).toHaveLength(2);
      const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
      const restored = await restoreFurnishing(
        cold,
        {
          ...operations,
          propose() {
            throw Error("Unexpected replay search");
          },
        },
        signal,
        edition,
      );
      expect(restored).toHaveLength(4);
      for (const row of restored)
        expect(cold.read().asset(row.owner)).toEqual(current.asset(row.owner));
    } finally {
      pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  },
);

it("guards actual operand type before a measured callback can claim an incompatible role", async () => {
  const { producer, desks } = await policies();
  const edition = await installPlayerFloor(
    [],
    await installGenerationPacks([producer]).semantics(setting),
  );
  const { journal, base, operations } = await floorFixture(edition);
  const host = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
  expect(
    await host.handle(
      journal,
      canonicalJson({
        ...base,
        entities: [{ id: "back", type: p.member, reuse: "new" }],
        constraints: [author.require("claim", writing, author.ref("back"))],
      }),
      new AbortController().signal,
    ),
  ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(desks).toEqual([]);
  expect(journal.head().revision).toBe(0);
});

it("preserves old operation bytes and rejects unlinked, ill-typed and conflicting uses", async () => {
  const { folio, consumer, stock } = await policies();
  const legacy: MeasuredPredicate = {
    symbol: unary(writing),
    version: "1",
    evaluate: () => true,
  };
  const link = (predicate: MeasuredPredicate, withConsumer = false) => {
    const producer: GenerationPack = {
      id: "folio",
      semantics: () => Promise.resolve([{ ...folio, rules: [], predicates: [predicate] }]),
    };
    return installGenerationPacks(withConsumer ? [consumer, producer] : [producer]).semantics(
      setting,
    );
  };
  const [prior] = await link(legacy);
  const version =
    "1.0.0-" +
    (await canonicalHash({
      setting,
      programs: [],
      implementations: [[writing, "1"]],
    }));
  const manifest = {
    schemaVersion: 1,
    namespace: "folio",
    version,
    dependencies: [stock.pin],
    symbols: [legacy.symbol],
  };
  expect(prior?.pin).toEqual({
    namespace: "folio",
    version,
    digest: await canonicalHash(manifest),
  });
  const typed = { ...legacy, requiresType: p.surface };
  expect((await link(typed))[0]?.pin).not.toEqual(prior?.pin);
  await expect(link({ ...typed, requiresType: "alien:Table" })).rejects.toThrow(/Unlinked/);
  await expect(
    link({
      ...typed,
      symbol: { ...legacy.symbol, signature: { args: [], result: { kind: "boolean" } } },
    }),
  ).rejects.toThrow(/non-unary/);
  await expect(
    installPlayerFloor([], await link({ ...typed, requiresType: "interior:Absent" })),
  ).rejects.toThrow();
  await expect(installPlayerFloor([], await link(legacy, true))).rejects.toThrow(
    /conflicting floor use/,
  );
  await expect(
    installPlayerFloor([], await link({ ...typed, requiresType: p.member }, true)),
  ).rejects.toThrow(/conflicting floor use/);
});
