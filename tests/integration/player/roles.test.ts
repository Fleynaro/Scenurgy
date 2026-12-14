import { floorPolicy as p } from "@scenurgy/interior-pack";
import { openRequirementEditor } from "@scenurgy/world-host/requirement-editor";
import { expect, it } from "vitest";
import { furnishing } from "../../../apps/client/player/capabilities/furnishing.player";

it("admits stock edits against the scoped catalog and refuses a dangling relationship atomically", async () => {
  const draft = await furnishing.author(
    "417",
    "00000000-0000-4000-8000-000000000001",
    new Map(furnishing.parameters.map((field) => [field.id, field.initial])),
  );
  const { metadata, authority } = await furnishing.admission(draft);
  const open = (command: string) => openRequirementEditor(command, metadata, authority);
  const editor = await open(draft.command);
  expect((await editor.types("Chair")).types.map((t) => t.id)).toContain(p.member);
  // An unreferenced stock item can be renamed without inventing a relationship or changing any other member.
  const added = await editor.applyRole({ kind: "add", id: "spare", type: p.member });
  const renamed = await (
    await open(added.command)
  ).applyRole({ kind: "rename", id: "spare", name: "extra" });
  const stock = await open(renamed.command);
  expect(stock.roles.map((r) => r.id)).toContain("extra");
  expect((await stock.applyRole({ kind: "remove", id: "extra" })).hash).toBe(draft.hash);
  const assigned = await stock.apply({
    id: "assign.extra",
    op: p.assigned,
    args: ['{"ref":"worktop"}', '{"ref":"extra"}'],
    priority: { strength: "hard" },
  });
  const linked = await open(assigned.command);
  for (const change of [
    { kind: "remove", id: "extra" },
    { kind: "rename", id: "extra", name: "other" },
  ] as const)
    await expect(linked.applyRole(change)).rejects.toHaveProperty(
      "path",
      "/constraints/" + String(stock.rows.length) + "/args/1/ref",
    );
  expect((await furnishing.review(draft, assigned.command)).hash).toBe(assigned.hash);
  // Duplicate identity, a predicate supplied as a type, and a malformed local name all leave the initial request intact.
  for (const change of [
    { kind: "add", id: "worktop", type: p.station },
    { kind: "add", id: "spare", type: p.assigned },
    { kind: "add", id: "bad name", type: p.member },
  ] as const)
    await expect(editor.applyRole(change)).rejects.toThrow();
  expect((await furnishing.review(draft, draft.command)).hash).toBe(draft.hash);
});
