import levels from "@scenurgy/levels-pack/site-stock";
import { installSiteProviders } from "@scenurgy/settlement-pack/specialists";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { openRequirementEditor, type GraphEdit } from "@scenurgy/world-host/requirement-editor";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { expect, it } from "vitest";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { bundledSite } from "../../../apps/client/composition/site-installation";

const root = "2ed8d996-65f4-4991-85c1-55cd38993da1";
const next = "121c8184-94be-4cea-948b-32b94a9e010a";
const brief: GraphEdit = {
  name: "bays",
  graph: {
    kind: "graph",
    directed: true,
    nodes: ["archive", "arrival", "loft", "plant", "study"],
    edges: [
      { id: "top", from: "arrival", to: "loft" },
      { id: "quiet", from: "loft", to: "study" },
      { id: "low", from: "arrival", to: "plant" },
      { id: "books", from: "loft", to: "archive" },
    ],
  },
};
const priority = { strength: "hard" } as const;
const op = "rooms:circulation";
const ref = (id: string) => JSON.stringify(author.ref(id));

/** @returns An ordinary editable sketch with more than one compatible role.
 * Different IDs exercise sharing independently of the physical witness. */
async function start() {
  const sketch = {
    size: 31,
    cellSize: 4,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    style: { period: 0.2, richness: 0.4, hue: 20 },
    items: [
      { id: "hall", form: "rooms:Interior", floors: 2 },
      { id: "depot", form: "rooms:Branching" },
      { id: "beacon", form: "light" },
    ],
  };
  const base = await site.author("7614", root, new Map([["sketch", canonicalJson(sketch)]]));
  const grant = await site.admission(base);
  const open = (command: string) =>
    openRequirementEditor(command, grant.metadata, grant.authority, undefined, grant.graphIssue);
  return { base, grant, open, editor: await open(base.command) };
}
it("adds a graph to a live sketch, rejoins the map and byte-roundtrips the offline intent on a fresh root", async () => {
  const { base, grant, editor } = await start();
  expect(editor.describe(op).operands[1]?.input).toMatchObject({
    kind: "graph",
    choices: [],
    fresh: "graph-1",
  });
  const ready = await editor.apply({ id: "connect", op, args: [ref("hall"), brief], priority });
  const reviewed = await site.review(base, ready.command);
  expect(reviewed.hash).toBe(ready.hash);
  expect(reviewed.ir?.shapes.bays).toMatchObject({
    kind: "graph",
    directed: true,
    nodes: ["archive", "arrival", "loft", "plant", "study"],
  });
  const linked = await site.editFields?.link?.(reviewed);
  if (!linked) throw Error("Graph should survive live map reopening");
  const joined = await linked.author(base.seed, root, linked.fields);
  expect(joined.hash).toBe(ready.hash);
  expect(linked.descriptors.map((d) => d.name)).toEqual(
    expect.arrayContaining(["connect · " + op, "Shape · bays"]),
  );
  const file = await exportGenerationPreset(ready.command, grant.metadata, grant.authority);
  const preset = readGenerationPreset(file);
  const second = allocatePlayerDraft(preset.seed, next);
  const { capability } = await resolvePlayerCatalog(preset.lock, second);
  const scope = await capability.admission(second);
  const imported = await preset.rebind(
    scope.metadata,
    scope.authority,
    parseDurableId("player:generate-" + next, ""),
  );
  expect(imported.command).not.toContain(base.identity.world);
  expect((await capability.review(second, imported.command)).hash).toBe(imported.hash);
  expect(await exportGenerationPreset(imported.command, scope.metadata, scope.authority)).toBe(
    file,
  );
}, 20000);

it("preserves a shared graph until an explicit copy, including every original numeric token", async () => {
  const { base, open } = await start();
  const precise = base.command.replace('"args":[0.2,', '"args":[0.200000000000000001,');
  expect(precise).not.toBe(base.command);
  const first = await (
    await open(precise)
  ).apply({ id: "A", op, args: [ref("hall"), brief], priority });
  const second = await (
    await open(first.command)
  ).apply({
    id: "B",
    op,
    args: [ref("depot"), JSON.stringify(author.shape(brief.name))],
    priority,
  });
  const shared = await open(second.command);
  const row = shared.rows.find((r) => r.id === "A");
  expect(shared.describe(op, row?.args).operands[1]?.input).toMatchObject({
    kind: "graph",
    choices: [{ name: "bays", shared: true }],
  });
  const variant = {
    ...brief,
    graph: {
      ...brief.graph,
      edges: brief.graph.edges.map((e) => (e.id === "books" ? { ...e, from: "arrival" } : e)),
    },
  };
  const replace = (target: GraphEdit) =>
    shared.apply({ id: "A", replace: "A", op, args: [ref("hall"), target], priority });
  await expect(replace(variant)).rejects.toThrow(/different name/u);
  const copy = await replace({ ...variant, name: "annex" });
  const check = await site.review(base, copy.command);
  const original = check.ir?.shapes.bays,
    copied = check.ir?.shapes.annex;
  if (original?.kind !== "graph" || copied?.kind !== "graph") throw Error("Expected both graphs");
  expect(original.edges).toContainEqual({ id: "books", from: "loft", to: "archive" });
  expect(copied.edges).toContainEqual({ id: "books", from: "arrival", to: "archive" });
  expect(copy.command).toContain("0.200000000000000001");
  const privateEdit = await (
    await open(copy.command)
  ).apply({ id: "B", replace: "B", op, args: [ref("depot"), variant], priority });
  expect((await site.review(base, privateEdit.command)).ir?.shapes.bays).toEqual(
    check.ir?.shapes.annex,
  );
}, 15000);

it("refuses cycles, wrong owners, foreign domains and unknown endpoints without changing the original draft", async () => {
  const { base, open, editor } = await start();
  const snapshot = base.command;
  const args = [ref("hall"), brief] as const;
  const row = { id: "paths", op, args, priority };
  for (const broken of [
    { ...row, args: [ref("beacon"), brief] },
    { ...row, priority: { strength: "default" as const } },
    { ...row, op: "site:at" },
    { ...row, args: [args[0], { ...brief, graph: { ...brief.graph, directed: false } }] },
    // Keep n-1 edges and two branches at the root. A detached cycle
    // still has one parent on every non-root node, but is unreachable.
    {
      ...row,
      args: [
        args[0],
        {
          ...brief,
          graph: {
            ...brief.graph,
            edges: [
              { id: "up", from: "arrival", to: "loft" },
              { id: "down", from: "arrival", to: "plant" },
              { id: "cross", from: "study", to: "archive" },
              { id: "back", from: "archive", to: "study" },
            ],
          },
        },
      ],
    },
    ...["arrival", "absent"].map((to) => ({
      ...row,
      args: [
        args[0],
        {
          ...brief,
          graph: {
            ...brief.graph,
            edges: [...brief.graph.edges, { id: "exit", from: "study", to }],
          },
        },
      ],
    })),
  ])
    await expect(editor.apply(broken)).rejects.toMatchObject({ code: "InvalidRequirement" });
  expect(base.command).toBe(snapshot);
  expect(editor.describe(op).operands[1]?.input).toMatchObject({ choices: [] });
  expect(await editor.apply(row)).toEqual(await (await open(snapshot)).apply(row));
}, 15000);

it("edits an undirected street graph on a retained edition without introducing graph-only room vocabulary", async () => {
  const old = "8978644b6815b9b2e33560d8f9fd663bb25f155d65dd8e3bd139cb106b47f677";
  const context = allocatePlayerDraft(parseWorldSeed("672"), root);
  const { capability } = await resolvePlayerCatalog(old, context);
  const grant = await capability.admission(context);
  expect(grant.metadata.lock).toBe(old);
  expect((await bundledSite()).metadata.lock).not.toBe(old);
  const source = await capability.author(
    context.seed,
    root,
    new Map(capability.parameters.map((p) => [p.id, p.initial])),
  );
  const editor = await openRequirementEditor(
    source.command,
    grant.metadata,
    grant.authority,
    undefined,
    grant.graphIssue,
  );
  expect(() => editor.describe(op)).toThrow();
  const paths = await editor.apply({
    id: "trip",
    op: "site:network",
    priority,
    args: [
      {
        name: "foot",
        graph: {
          kind: "graph",
          directed: false,
          nodes: ["wayhouse", "market"],
          edges: [{ id: "road", from: "wayhouse", to: "market" }],
        },
      },
    ],
  });
  const reviewed = await capability.review(context, paths.command);
  expect(reviewed.ir?.shapes.foot).toEqual({
    kind: "graph",
    directed: false,
    nodes: ["market", "wayhouse"],
    edges: [{ id: "road", from: "market", to: "wayhouse" }],
  });
}, 20000);

it("keeps advice local to the installed provider without changing the pinned recipe bytes", async () => {
  const bare = {
    ...levels,
    recipes: levels.recipes.map(({ graphIssue, ...recipe }) => {
      if (graphIssue) expect(recipe.graphOperation).toBeDefined();
      return recipe;
    }),
  };
  const [a, b] = await Promise.all([installSiteProviders([levels]), installSiteProviders([bare])]);
  expect(a.metadata.lock).toBe(b.metadata.lock);
  expect(a.stock.rows.some((r) => typeof r.graphIssue === "function")).toBe(true);
  expect(b.stock.rows.every((r) => !r.graphIssue)).toBe(true);
});
