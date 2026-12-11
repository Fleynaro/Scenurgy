import { expect, it, vi } from "vitest";
import { author } from "@scenurgy/contracts";
import type { LocalRuleDraft } from "@scenurgy/contracts";
import type { LogicalObservation } from "@scenurgy/solver";
import { fixture, packRules, scene } from "./fixture";

it.each([
  ["tavern", scene.tavern, scene.safe, scene.chairB],
  ["reading room", scene.library, scene.desk, scene.bench],
])(
  "composes the same use-interface and reach rules in a %s",
  async (_label, venue, station, seat) => {
    // Identical admitted rules: a bench can satisfy the seat interface of a desk;
    // a chair is not a prerequisite, nor is a concrete venue type or geometry builder.
    const { session, measured, journal, head } = await fixture({ venue, surfaces: [station] });
    expect(session.step(100)).toMatchObject({
      kind: "Witness",
      assignment: { venue, surface: station },
    });
    expect(measured).toEqual([[station, seat]]);
    expect(journal.snapshot().head).toEqual(head); // No declared relation, position or support was published.
  },
);

it("refutes insufficient actual reach and reports the activating catalog effect", async () => {
  const { session, measured } = await fixture({ surfaces: [scene.unsafe] });
  expect(session.step(100)).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/kit:access/reach <- catalog/kit:interface/obligation"],
  });
  // The use assignment itself was legitimate. Neither a spare seat in this room
  // nor a chair attached to another table should have reached the physical adapter.
  expect(measured).toEqual([[scene.unsafe, scene.chairA]]);
});

it("rebuilds from this assignment and account of all prior work under tiny slices", async () => {
  const finish = vi.fn<LogicalObservation["finish"]>();
  const opts = {
    surfaces: [scene.unsafe, scene.safe],
    options: { instrumentation: { start: () => ({ finish }) } },
  };
  const { session, measured } = await fixture(opts);
  let result = session.step(1);
  for (let i = 0; result.kind === "Running" && i < 100; i++) result = session.step(1);
  const cold = (await fixture(opts)).session.step(100);
  expect(result).toEqual(cold);
  expect(result).toMatchObject({ kind: "Witness", assignment: { surface: scene.safe } });
  expect(measured).toEqual([
    [scene.unsafe, scene.chairA],
    [scene.safe, scene.chairB],
  ]);
  const attrs = finish.mock.calls.find(([, outcome]) => outcome === "Witness")?.[2];
  expect(attrs?.["scenurgy.solver.relation_join_visits"]).toBeGreaterThan(0);
});

it("retracts the first context's support even when both branches keep the exact same owner identity", async () => {
  // A shared work surface sits at the boundary of two candidate contexts. Both
  // branches use the same relation symbol, station type and station identity.
  // Only the branch-local venue binding and its assigned seat have changed.
  const { session, measured } = await fixture({
    venues: [scene.library, scene.tavern],
    surfaces: [scene.shared],
  });
  expect(session.step(100)).toMatchObject({
    kind: "Witness",
    assignment: { venue: scene.tavern, surface: scene.shared },
  });
  expect(measured).toEqual([
    [scene.shared, scene.farAtShared],
    [scene.shared, scene.nearAtShared],
  ]);
});

it("deduplicates already known memberships but never substitutes requirement support for a false relation", async () => {
  const overlap = await fixture({ baseAssociation: true });
  expect(overlap.session.step(100)).toMatchObject({ kind: "Witness" });
  expect(overlap.measured).toEqual([[scene.safe, scene.chairB]]);
  const refusal = await fixture({ rejectedRelation: true });
  expect(refusal.session.step(100)).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/kit:assign/pair"],
  });
  expect(refusal.measured).toEqual([]);
});

it("does not convert open membership, unknown guards, relations, geometry, or membership type into a witness", async () => {
  for (const gap of [
    { scopeOpen: true },
    { unknownGuard: true },
    { unknownRelation: true },
    { unknownGeometry: true },
    { lowerType: "kit:Bench" },
  ]) {
    const { session, measured } = await fixture(gap);
    const result = session.step(100);
    if (result.kind !== "Unresolved")
      throw new Error("Missing semantic evidence must prevent a witness");
    expect(result.reasons).toContain("CheckReason:ConditionalRule");
    // Positive known rows can still be checked despite other open evidence.
    // A Seat role alone, however, is no proof of the specific Bench subtype.
    expect(measured).toHaveLength("lowerType" in gap ? 0 : 1);
  }
});

it("bounds scans cumulatively without dropping uninspected matches", async () => {
  const opts = {
    options: { ruleLimits: { maxRules: 80, maxMatches: 80, maxEffects: 80, maxRelationVisits: 1 } },
  };
  const { session, measured } = await fixture(opts);
  const result = session.step(100);
  if (result.kind !== "Unresolved") throw new Error("Join exhaustion is not evidence of absence");
  expect(result.reasons).toContain("CheckReason:RelationJoinBudget");
  expect(measured).toHaveLength(0);
});

it("allows normal local rule matches to consume support but never injects the edge into guard or negative evidence", async () => {
  const local: LocalRuleDraft = {
    id: "local:measure",
    match: { type: "kit:Seat", as: "seat", within: { ref: "surface" }, via: "kit:serves" },
    derive: [
      author.require("impossible", "kit:same", author.ref("surface"), author.variable("seat")),
    ],
  };
  const unguarded = await fixture({ local: [local] });
  expect(unguarded.session.step(100)).toMatchObject({
    kind: "Refuted",
    constraints: ["local:measure/impossible <- catalog/kit:assign/pair"],
  });
  const guarded = await fixture({
    local: [
      {
        ...local,
        guard: author.call(
          "kit:exists",
          { membersOf: "surface", via: "kit:needsAccess", type: "kit:Seat" },
          { as: "actualSeat", where: true },
        ),
      },
    ],
  });
  expect(guarded.session.step(100)).toMatchObject({ kind: "Witness" });
  // Changing a relation operator, forgetting a trigger, or promoting a ranked
  // effect must not accidentally turn an authored intention into a true fact.
  const withoutTriggers = await fixture({ surfaces: [scene.unsafe], triggers: [] });
  expect(withoutTriggers.session.step(100)).toMatchObject({ kind: "Witness" });
  expect(withoutTriggers.measured).toEqual([]);
  const preference = await fixture({
    local: [
      {
        ...local,
        derive: [
          {
            id: "usual",
            strength: "default",
            op: "kit:same",
            args: [author.ref("surface"), author.variable("seat")],
          },
        ],
      },
    ],
  });
  const result = preference.session.step(100);
  if (result.kind !== "Unresolved")
    throw new Error("An unsupported preference was promoted or dropped");
  expect(result.reasons).toContain("CheckReason:PolicyIntegrationPending");
});

it("rejects dependency cycles, unsafe publication signatures, and missing or duplicate trigger entries", async () => {
  const cyclic = packRules().map((rule) =>
    rule.id === "local:assign"
      ? {
          ...rule,
          match: { ...rule.match, via: "kit:needsAccess" },
        }
      : rule,
  );
  await expect(fixture({ program: cyclic })).rejects.toThrow("Cyclic catalog relation triggers");
  // A typed binary boolean spatial operator isn't automatically a direct
  // semantic relation, even when its effect is hard and invariant.
  const computed = packRules().map((rule) =>
    rule.id === "local:interface"
      ? {
          ...rule,
          derive: [
            author.require(
              "obligation",
              "kit:same",
              author.ref("surface"),
              author.variable("item"),
            ),
          ],
        }
      : rule,
  );
  await expect(fixture({ program: computed })).rejects.toThrow("positive direct relation");
  const valid = { rule: "kit:assign", effect: "pair" };
  await expect(fixture({ triggers: [valid, valid] })).rejects.toThrow(
    "Duplicate catalog relation trigger",
  );
  await expect(fixture({ triggers: [{ ...valid, effect: "missing" }] })).rejects.toThrow(
    "Unknown catalog relation trigger",
  );
});
