import {
  author,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { accessPolicyIds } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import type { OperationObservation } from "@scenurgy/telemetry";
import { describe, expect, it } from "vitest";
import {
  accessDraft,
  accessGeneration,
  installedAccess,
  restoreAccess,
} from "@scenurgy/settlement-pack/specialists/access/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  accessEnvironment,
  inferAccess,
} from "@scenurgy/settlement-pack/specialists/access/observations";
import { accessContext, accessScope } from "@scenurgy/settlement-pack/specialists/access/evidence";

const signal = new AbortController().signal;

async function fresh(name: string) {
  const { catalog } = await installedAccess();
  const initial = {
    catalog,
    world: parseDurableId("test:" + name, ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(41017),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  return { initial, journal: new WorldJournal(initial) };
}

function empty(journal: WorldJournal) {
  expect(journal.head()).toMatchObject({ revision: 0, nextSequence: 1, commandCursor: 0 });
  expect(journal.batches(undefined, 16)).toEqual([]);
  expect(journal.commandReceipts(undefined, 16)).toEqual([]);
}

describe("rule-derived passage capabilities and bounded context", () => {
  it("resolves two geometries under one catalog and one public command without a scene switch", async () => {
    const entry = await installedWorldGeneration();
    const policies = [
      {
        name: "first",
        x0: 28,
        x1: 56,
        design: "access:level-surface",
        witness: "94d40906547baf110dd7631ca9404d68c327532cfcec692a8fb0e18ba99a3809",
        requirements: [accessPolicyIds.support],
      },
      {
        name: "second",
        x0: 2,
        x1: 30,
        design: "access:spanning-surface",
        requirements: [accessPolicyIds.crossing, accessPolicyIds.support].sort(),
      },
    ];
    const locks = new Set<string>();
    for (const p of policies) {
      const { initial, journal } = await fresh(p.name);
      locks.add(journal.head().catalog);
      const draft = accessDraft(journal.head(), [p.x0, -8, 30], [p.x1, 16, 34]);
      // IDs and ordering describe the author's request, not the role binder or a chosen builder.
      const renamed: GenerationDraft = {
        ...draft,
        entities: [
          { id: "someWay", type: accessPolicyIds.passage, reuse: "new" },
          { id: "passage", type: accessPolicyIds.area, reuse: "new" },
        ],
      };
      const result = await entry.handle(journal, canonicalJson(renamed), signal);
      expect(result).toMatchObject({
        kind: "Committed",
        outcome: { revision: 1, bindings: { passage: "access:area" } },
      });
      expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1, nextSequence: 5 });
      expect(await entry.handle(journal, renamed, signal)).toMatchObject({
        kind: "GenerationFinalized",
        receipt: { kind: "Committed" },
      });
      const cold = WorldJournal.recover(initial, {
        head: journal.head(),
        batches: journal.batches(undefined, 16),
        receipts: journal.commandReceipts(undefined, 16),
      });
      const actual = await restoreAccess(cold, signal);
      expect(actual).toMatchObject({
        design: p.design,
        obligations: p.requirements,
        proof: { lengthMm: 28000, clearWidthMm: 3000, startXmm: p.x0 * 1000, endXmm: p.x1 * 1000 },
      });
      // Fixed evidence read from the historical generation branch before provider extensions.
      if (p.witness) expect(actual?.witness).toBe(p.witness);
      expect(actual?.mesh.geometry.indices.length).toBeGreaterThan(0);
      expect(actual?.mesh.collision.indices.length).toBeGreaterThan(0);
      expect(cold.head().commandCursor).toBe(1);
    }
    expect([...locks]).toEqual([
      "c2ac65ef3a5b680ec5d864356b1d22f67839f861392c4b41982b79607d3fa432",
    ]);
  });

  it("records separate preparation and F11 specialist passes without diagnostic authority", async () => {
    const { journal } = await fresh("traced");
    const finished: { phase: string; outcome: string }[] = [];
    const watch = (phase: string): OperationObservation => ({
      child: watch,
      finish: (outcome) => {
        finished.push({ phase, outcome });
      },
    });
    const run = await accessGeneration(journal, { observe: watch });
    const draft = accessDraft(journal.head(), [2, -8, 30], [30, 16, 34]);
    expect(await run.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    // Candidate enumeration occurs once to solve and again to prove the exact selected offer.
    // These low-cardinality operation names do not carry World IDs or user requirements.
    for (const phase of ["generation.specialists.offers", "spatial.access.spanning_deck"]) {
      expect(finished.filter((span) => span.phase === phase)).toEqual([
        { phase, outcome: "ok" },
        { phase, outcome: "ok" },
      ]);
    }
  });

  it("does not borrow context when the owner or complete measurement is missing", async () => {
    const { journal } = await fresh("isolation");
    const roles = { area: parseLocalId("home", ""), passage: parseLocalId("route", "") };
    const owner = parseDurableId("room:home", ""),
      other = parseDurableId("room:other", ""),
      route = parseDurableId("way:home", "");
    const context = {
      ...accessContext,
      world: journal.head().world,
      timeline: journal.head().timeline,
      catalog: journal.head().catalog,
      revision: 0,
      scope: accessScope,
      seed: journal.head().seed,
      overlapsWater: true,
    };
    expect(inferAccess(context, roles, owner, route)?.requiredOperations).toEqual(
      [accessPolicyIds.crossing, accessPolicyIds.support].sort(),
    );
    expect(
      inferAccess({ ...context, overlapsWater: undefined }, roles, owner, route),
    ).toBeUndefined();
    const read = accessEnvironment(roles, { [roles.area]: owner, [roles.passage]: route }, true);
    expect(read.members(other, accessPolicyIds.member, accessPolicyIds.passage)).toEqual({
      members: [],
      complete: false,
    });
    expect(read.members(owner, accessPolicyIds.member, accessPolicyIds.passage)).toEqual({
      members: [route],
      complete: true,
    });
    empty(journal);
  });

  it("does not publish over an unsupported span or ignore a downstream geometry constraint", async () => {
    const { journal } = await fresh("refusals");
    const run = await accessGeneration(journal);
    // This crosses verified water but no registered proof can span this particular envelope.
    const tooLong = accessDraft(journal.head(), [2, -8, 30], [36, 16, 34]);
    expect(await run.handle(tooLong, signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    empty(journal);

    const dry = accessDraft(journal.head(), [28, -8, 30], [56, 16, 34]);
    const narrow: GenerationDraft = {
      ...dry,
      commandId: "access:explicit-limit",
      shapes: { limit: { kind: "volume", min: [28, -8, 31], max: [56, 16, 33] } },
      constraints: [
        author.require("within", "access:within", author.ref("passage"), author.shape("limit")),
      ],
    };
    // There is physical support, but the separately admitted hard geometry predicate still fails.
    expect(await run.handle(narrow, signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    empty(journal);
  });
});
