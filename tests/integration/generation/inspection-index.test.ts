import type { GenerationDecision } from "@scenurgy/generation";
import { author, canonicalJson, GenerationGateway } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorAuthority,
  furnishingGeneration,
  installedFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { expect, it } from "vitest";
import { discoverCatalog } from "../../../apps/client/player/inspector/catalog";
import {
  inspectionIndex,
  filterItems,
  ruleKey,
} from "../../../apps/client/player/inspector/indexes";
import { floorFixture } from "./floor-fixture";

/** @param edit - Additional checked roots in an otherwise empty room.
 * @returns A genuine publication and the same immutable index used by the player. */
async function inspect(edit: Pick<GenerationDraft, "constraints" | "entities" | "rules">) {
  const [catalog, edition] = await Promise.all([discoverCatalog(), installedFurnishing()]);
  const { journal, operations, base } = await floorFixture(edition);
  const command = canonicalJson({ ...base, ...edit });
  const head = journal.head();
  const admitted = await new GenerationGateway(edition.metadata, floorAuthority(head)).admit(
    command,
  );
  if (admitted.kind !== "Admitted") throw Error("Missing admission");
  const hostEvidence: GenerationEvidence[] = [];
  const trace: GenerationDecision[] = [];
  const coordinator = await furnishingGeneration(journal, operations, {
    edition,
    trace(record) {
      trace.push(record);
    },
    inspect(report) {
      hostEvidence.push(report);
    },
  });
  const result = await coordinator.handle(command, new AbortController().signal);
  expect(result.kind).toBe("Committed");
  const [evidence] = hostEvidence;
  if (!evidence) throw Error("Missing selected plan");
  const { ir, hash } = admitted;
  return inspectionIndex(catalog, {
    title: "Floor",
    phase: "Committed",
    installation: "furnishing",
    lock: head.catalog,
    request: {
      command,
      hash,
      ir,
      seed: head.seed,
      identity: { world: head.world, timeline: head.timeline },
    },
    seed: head.seed,
    evidence,
    trace,
  });
}

it("links all equivalent root IDs and orders prerequisites before consumers without modifying the catalog", async () => {
  const model = await inspect({
    entities: [],
    constraints: [author.require("beta", p.seatedWork), author.require("alpha", p.seatedWork)],
  });
  expect(model.unlinked).toEqual([]);
  expect(model.lists.requirements).toHaveLength(2);
  const [first, second] = model.lists.applied;
  if (first?.kind !== "rule" || second?.kind !== "rule") throw Error("Missing rule links");
  expect(first.rule.id).toBe(p.provideSurface);
  expect(second.rule.id).toBe(p.equip);
  expect(first.effects[0]?.premises).toEqual([
    { kind: "constraint", id: "alpha" },
    { kind: "constraint", id: "beta" },
  ]);
  expect(
    filterItems(model.lists.rules, "LAYOUT:seatedWORK", {
      "Asset pack": "Interior",
      "Run status": "Applied",
    }),
  ).toEqual([first]);
  expect(inspectionIndex(await discoverCatalog()).lists.applied).toEqual([]);
});

it("uses the authored assignment and keeps unmatched Director rules separate from the applied list", async () => {
  const model = await inspect({
    entities: [
      { id: "artist", type: p.member },
      { id: "slab", type: p.station },
      { id: "unused", type: p.station },
    ],
    constraints: [
      author.require("activity", p.seatedUse, author.ref("slab")),
      author.require("place", p.assigned, author.ref("slab"), author.ref("artist")),
    ],
    rules: [
      {
        id: "local:idle",
        match: { as: "person", type: p.member, within: { ref: "unused" }, via: p.assigned },
        derive: [author.require("timber", p.wood, author.variable("person"), "oak")],
      },
    ],
  });
  expect(model.lists.entities).toHaveLength(3);
  const seating = model.index.get(ruleKey("furnishing", p.equip));
  if (seating?.kind !== "rule") throw Error("Missing assignment");
  expect(seating.effects.some((e) => e.description.includes("Slot covered by artist"))).toBe(true);
  expect(model.index.get(ruleKey("furnishing", "local:idle", true))).toMatchObject({
    applied: false,
    effects: [],
  });
  expect(filterItems(model.lists.applied, "idle", {})).toHaveLength(0);
});

it("never misattributes an inactive edition or an unknown local ID to a catalog program", async () => {
  const catalog = await discoverCatalog();
  const model = inspectionIndex(catalog, {
    title: "Historical layout",
    installation: "furnishing",
    phase: "Restored",
    lock: "unknown",
    seed: "1",
    evidence: {
      entities: [],
      partial: true,
      effects: [
        { kind: "local", rule: p.useRule, description: "Unlinked request", roles: [] },
        { kind: "pack", rule: p.useRule, description: "Unlinked program", roles: [] },
      ],
    },
  });
  expect(model.unlinked).toHaveLength(2);
  expect(model.lists.applied).toHaveLength(0);
  expect(
    filterItems(model.lists.rules, "", { "Run status": "Other edition" }).length,
  ).toBeGreaterThan(0);
});

it("links the actual joint search, independent check and resolution to a renamed functional role", async () => {
  const model = await inspect({
    entities: [{ id: "westCounter", type: p.station }],
    constraints: [author.require("operate", p.seatedUse, author.ref("westCounter"))],
  });
  const ordered = model.lists.decisions.map(({ event }) => [event.phase, event.outcome]);
  expect(ordered).toContainEqual(["providers", "considered"]);
  expect(ordered).toContainEqual(["specialist", "accepted"]);
  expect(ordered.slice(-2)).toEqual([
    ["verification", "verified"],
    ["resolution", "accepted"],
  ]);
  const candidates = filterItems(model.lists.decisions, "WESTCOUNTER interior:joineryTable", {
    Outcome: "Considered",
  });
  expect(candidates).toHaveLength(1);
  const [choice] = candidates;
  if (choice?.kind !== "decision") throw Error("Missing provider search");
  expect(
    choice.related.some((key) => {
      const linked = model.index.get(key);
      return (
        linked?.kind === "decision" &&
        linked.event.phase === "specialist" &&
        linked.event.outcome === "accepted"
      );
    }),
  ).toBe(true);
  expect(
    model.run?.evidence?.entities.find((entity) => entity.role === "westCounter")?.provider,
  ).toBe("interior:joineryTable");
});

it("preserves conflicts and budget limits without assigning a rejected provider to a retry or a stopped world", async () => {
  const specialist = "extension:arrange";
  const trace: GenerationDecision[] = [
    {
      specialist,
      phase: "providers",
      outcome: "considered",
      branch: 1,
      offers: [{ role: "guest", type: "ext:Bench", provider: "ext:folding" }],
    },
    {
      specialist,
      phase: "specialist",
      outcome: "rejected",
      branch: 1,
      reason: "RejectedAssignment",
    },
    { specialist, phase: "resolution", outcome: "rejected", reason: "Stale" },
    { specialist, phase: "expansion", outcome: "considered" },
    {
      specialist,
      phase: "specialist",
      outcome: "unresolved",
      branch: 1,
      reason: "IncompleteContext",
    },
    { specialist, phase: "limit", outcome: "truncated" },
    { specialist, phase: "resolution", outcome: "unresolved", reason: "BudgetExceeded" },
  ];
  const original = structuredClone(trace);
  const model = inspectionIndex(await discoverCatalog(), {
    title: "Failed retry",
    phase: "Stopped",
    installation: "furnishing",
    seed: "0",
    trace,
  });
  expect(filterItems(model.lists.decisions, "ext:folding", { Outcome: "Rejected" })).toHaveLength(
    1,
  );
  expect(filterItems(model.lists.decisions, "ext:folding", { Outcome: "Unresolved" })).toHaveLength(
    0,
  );
  expect(
    filterItems(model.lists.decisions, "BudgetExceeded", { Outcome: "Unresolved" }),
  ).toHaveLength(1);
  expect(filterItems(model.lists.decisions, "", { Outcome: "Truncated" })).toHaveLength(1);
  expect(model.lists.applied).toHaveLength(0);
  expect(model.lists.entities).toHaveLength(0);
  expect(trace).toEqual(original);
});
