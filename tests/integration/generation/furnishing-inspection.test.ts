import { expect, it } from "vitest";
import { author, canonicalJson } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { WorldJournal } from "@scenurgy/world";
import { furnishingGeneration, restoreFurnishing } from "@scenurgy/interior-pack/specialists";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { floorFixture } from "./floor-fixture";

it("reports the checked local guard, pack defaults, replacement and originating access on their actual members only", async () => {
  const { journal, genesis, operations, base } = await floorFixture();
  const stop = new AbortController().signal;
  const reports: GenerationEvidence[] = [];
  const revisions: number[] = [];
  const host = await furnishingGeneration(journal, operations, {
    inspect: (evidence) => {
      reports.push(evidence);
      revisions.push(journal.head().revision);
      throw Error("Inspector unavailable after receiving the report");
    },
  });
  const owner = author.ref("surface"),
    member = author.variable("guest");
  const match = { within: { ref: "surface" }, type: p.seating, as: "guest", via: p.assigned };
  const draft: GenerationDraft = {
    ...base,
    entities: [
      { id: "surface", type: p.surface },
      ...["east", "west", "free"].map((id) => ({ id, type: p.seating })),
    ],
    constraints: [
      author.require("activity", p.seatedUse, owner),
      author.require("checkedAccess", p.needs, owner, author.ref("east")),
      ...["east", "west"].map((id) =>
        author.require("link." + id, p.assigned, owner, author.ref(id)),
      ),
    ],
    rules: [
      {
        id: "local:finish",
        match,
        guard: author.call(p.assigned, owner, member),
        derive: [author.require("timber", p.wood, member, "walnut")],
      },
      {
        id: "local:reverse",
        match,
        guard: author.call(p.assigned, member, owner),
        derive: [author.require("excluded", p.wood, member, "oak")],
      },
    ],
    overrides: [
      {
        id: "turnEast",
        rule: p.useRule,
        effect: "orientation",
        selector: { ref: "east" },
        replacement: author.require("reverse", p.away, owner, author.ref("east")),
      },
    ],
  };
  const refused = {
    ...draft,
    commandId: "floor:refused",
    constraints: [
      ...draft.constraints,
      author.require("incompatible", p.wood, author.ref("west"), "oak"),
    ],
  };
  expect(await host.handle(refused, stop)).toMatchObject({ kind: "Unresolved" });
  expect(reports).toEqual([]);
  const result = await host.handle(draft, stop);
  expect(result.kind).toBe("Committed");
  expect(await host.handle(draft, stop)).toMatchObject({ kind: "GenerationFinalized" });
  expect(revisions).toEqual([1]);
  const [report] = reports;
  if (!report || result.kind !== "Committed") throw Error("Missing committed report");
  expect(
    report.expanded?.provenance.some((node) =>
      node.authoredBindings?.some((edge) => edge.rule === p.equip),
    ),
  ).toBe(true);
  expect(report.effects.filter((e) => e.kind === "local").map((e) => [e.rule, e.roles])).toEqual([
    ["local:finish", ["east", "surface"]],
    ["local:finish", ["surface", "west"]],
  ]);
  expect(report.effects.every((e) => !e.roles.includes("free"))).toBe(true);
  expect(report.effects.filter((e) => e.suppressed)).toMatchObject([
    {
      rule: p.useRule,
      roles: ["east", "surface"],
      overrides: ["turnEast"],
      detail: {
        original: { expression: { op: p.toward } },
        match: { requirements: ["link.east"] },
      },
    },
  ]);
  const replacement = report.effects.find(
    (e) => !e.suppressed && e.overrides?.includes("turnEast"),
  );
  expect(replacement).toMatchObject({
    rule: p.useRule,
    roles: ["east", "surface"],
    premises: [{ kind: "constraint", id: "link.east" }],
  });
  expect(replacement?.description).toContain(p.away);
  const normal = report.effects.find(
    (e) => e.rule === p.useRule && e.roles.includes("west") && e.description.includes(p.toward),
  );
  expect(normal).toMatchObject({
    roles: ["surface", "west"],
    detail: { predicate: { strength: "default" } },
  });
  const spacing = report.effects.find((e) => e.rule === p.spacingRule && e.roles.includes("east"));
  expect(spacing).toMatchObject({
    roles: ["east", "surface"],
    antecedents: [{ kind: "pack", rule: p.useRule }],
  });
  expect(spacing?.premises).toBeUndefined();
  expect(report.entities.map((e) => [e.role, e.owner])).toEqual(
    Object.entries(result.outcome.bindings),
  );
  const east = report.entities.find((entity) => entity.role === "east");
  expect(east).toMatchObject({
    detail: { parameters: { wood: "walnut" }, station: "layout:surface" },
  });
  expect(east?.description).toContain("walnut");
  const eastOwner = result.outcome.bindings.east;
  if (!eastOwner) throw Error("Missing committed seat");
  const binding = journal.read().asset(eastOwner);
  expect(east).toMatchObject({
    provider: binding?.recipe.provider,
    detail: { pose: binding?.pose },
  });
  const baseline = await floorFixture();
  const plain = await furnishingGeneration(baseline.journal, baseline.operations);
  expect(await plain.handle(draft, stop)).toEqual(result);
  const persisted = (world: WorldJournal) =>
    canonicalJson([world.head(), world.batches(undefined, 8), world.commandReceipts(undefined, 8)]);
  expect(persisted(journal)).toBe(persisted(baseline.journal));
  const cold = WorldJournal.recover(genesis, {
    head: journal.head(),
    batches: journal.batches(undefined, 8),
    receipts: journal.commandReceipts(undefined, 8),
  });
  const recovered: GenerationEvidence[] = [];
  await restoreFurnishing(cold, operations, stop, undefined, (report) => {
    recovered.push(report);
    return Promise.reject(Error("Read-only panel was closed"));
  });
  expect(recovered).toEqual([{ partial: true, effects: [], entities: report.entities }]);
});
