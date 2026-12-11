import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { accessGoalIds as goal, accessPolicyIds as p } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedGoalAccess } from "@scenurgy/settlement-pack/specialists/access/catalog";
import { accessDraft, restoreAccess } from "@scenurgy/settlement-pack/specialists/access/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;
const area = parseDurableId("access:area", "");

/** @param name - Independent World identity. @param x0 - First surveyed X in metres.
 * @param x1 - Second surveyed X in metres. @returns A role-free public goal and an empty journal. */
async function world(name: string, x0: number, x1: number) {
  const { catalog } = await installedGoalAccess();
  const initial = {
    catalog,
    world: parseDurableId("test:" + name, ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(41017),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(initial);
  const draft: GenerationDraft = {
    ...accessDraft(journal.head(), [x0, -8, 30], [x1, 16, 34]),
    entities: [],
    constraints: [author.require("connectSite", goal.connect)],
  };
  return { initial, journal, draft };
}

it.each([
  { name: "dry", x0: 28, x1: 56, design: "access:level-surface", operations: [p.support] },
  {
    name: "wet",
    x0: 2,
    x1: 30,
    design: "access:spanning-surface",
    operations: [p.crossing, p.support].sort(),
  },
])(
  "derives a scoped area and a passage from one $name connection goal and restores its actual geometry",
  async ({ name, x0, x1, design, operations }) => {
    const { initial, journal, draft } = await world(name, x0, x1);
    const installed = await installedWorldGeneration();
    const wire = canonicalJson(draft);
    const result = await installed.handle(journal, wire, signal);
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    if (result.kind !== "Committed") throw Error("Missing connection receipt");
    const edges = journal.read().relations(area, p.member, "out", undefined, 4);
    expect(edges).toHaveLength(1);
    const route = edges[0]?.to;
    if (!route) throw Error("Missing route for the generated area");
    expect(Object.values(result.outcome.bindings).sort()).toEqual([area, route].sort());
    expect(journal.read().entity(area)?.types).toContain(p.area);
    expect(journal.read().entity(route)).toMatchObject({ types: [p.passage], design });
    expect(await installed.handle(journal, wire, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(journal.batches(undefined, 4)).toHaveLength(1);
    const cold = WorldJournal.recover(initial, {
      head: journal.head(),
      batches: journal.batches(undefined, 4),
      receipts: journal.commandReceipts(undefined, 4),
    });
    const proof = await restoreAccess(cold, signal);
    expect(proof).toMatchObject({
      design,
      obligations: operations,
      proof: { startXmm: x0 * 1000, endXmm: x1 * 1000, clearWidthMm: 3000 },
    });
    expect(proof?.mesh.geometry.indices.length).toBeGreaterThan(0);
    expect(proof?.mesh.collision.indices.length).toBeGreaterThan(0);
    expect(cold.head().commandCursor).toBe(1);
  },
);

it.each([false, true])(
  "uses the named service area's passage without duplicating an explicitly bound member (given=%s)",
  async (given) => {
    const { journal, draft } = await world("named", 28, 56);
    const installed = await installedWorldGeneration();
    const request: GenerationDraft = {
      ...draft,
      entities: [
        ...(given ? [{ id: "walk", type: p.passage, reuse: "new" as const }] : []),
        { id: "harbour", type: p.area, reuse: "new" },
      ],
      constraints: [
        author.require("staff", goal.serve, author.ref("harbour")),
        ...(given
          ? [author.require("linked", p.member, author.ref("harbour"), author.ref("walk"))]
          : []),
      ],
    };
    const result = await installed.handle(journal, request, signal);
    expect(result).toMatchObject({ kind: "Committed", outcome: { bindings: { harbour: area } } });
    if (result.kind !== "Committed") throw Error("Missing service receipt");
    const rows = journal.read().relations(area, p.member, "out", undefined, 4);
    expect(rows).toHaveLength(1);
    expect(Object.keys(result.outcome.bindings)).toHaveLength(2);
    if (given) expect(result.outcome.bindings.walk).toBe(rows[0]?.to);
    expect(journal.read().byType(p.passage, undefined, 4)).toHaveLength(1);
  },
);

it("preserves a hard dry-only design over water and keeps an unsupported span unresolved without writing an area", async () => {
  const installed = await installedWorldGeneration();
  const { journal, draft } = await world("unresolved", 2, 36);
  expect(await installed.handle(journal, draft, signal)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  const pinned: GenerationDraft = {
    ...draft,
    commandId: "test:hardDesign",
    entities: [
      { id: "bank", type: p.area, reuse: "new" },
      { id: "route", type: p.passage, design: "access:level-surface", reuse: "new" },
    ],
    constraints: [
      author.require("goal", goal.serve, author.ref("bank")),
      author.require("fix", p.member, author.ref("bank"), author.ref("route")),
    ],
  };
  expect(await installed.handle(journal, pinned, signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0, nextSequence: 1 });
  expect(journal.batches(undefined, 4)).toEqual([]);
  expect(journal.commandReceipts(undefined, 4)).toEqual([]);
  expect(journal.read().entity(area)).toBeUndefined();
});
