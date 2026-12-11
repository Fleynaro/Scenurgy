import { expect, it } from "vitest";
import { author } from "@scenurgy/contracts";
import type { ConstraintDraft } from "@scenurgy/contracts";
import { fixture, scene } from "./fixture";

/** The opt-in is tied to a registered default effect. Mandatory rules stay mandatory. */
const trial = { formals: "abstract", customary: true, tryDefault: true } as const;

it.each([
  [scene.tavern, scene.safe, scene.chairB, "staffRoom", "counter"],
  [scene.library, scene.desk, scene.bench, "researchWing", "worktop"],
])(
  "retains one scoped customary interaction in %s",
  async (venue, station, seat, building, surface) => {
    const { session, measured } = await fixture({
      ...trial,
      venue,
      surfaces: [station],
      names: { venue: building, surface },
    });
    const result = session.step(100);
    expect(result).toMatchObject({ kind: "Witness", assignment: { [surface]: station } });
    expect(result).not.toHaveProperty("defaultDefeat");
    expect(measured).toEqual([[station, seat]]);
  },
);

it("prefers a fully supported default to the first fallback even when independent soft ranking favors the fallback", async () => {
  const preferred: ConstraintDraft = {
    id: "rankFirst",
    strength: "soft",
    tier: 0,
    weight: 10,
    op: "kit:same",
    args: [author.ref("surface"), author.ref("fixedSeat", ["kit:station"])],
  };
  const { session, measured } = await fixture({
    ...trial,
    surfaces: [scene.unsafe, scene.safe],
    // A separate seat property supplies the comparison value without introducing
    // a second surface identity into the abstract producer's domain.
    additional: [{ role: "fixedSeat", id: scene.chairA, type: "kit:Seat" }],
    constraints: [preferred],
  });
  const result = session.step(100);
  expect(result).toMatchObject({
    kind: "Witness",
    assignment: { surface: scene.safe },
    ranking: { kind: "Exhaustive" },
  });
  expect(result).not.toHaveProperty("defaultDefeat");
  expect(measured).toEqual([
    [scene.unsafe, scene.chairA],
    [scene.safe, scene.chairB],
  ]);
});

it("publishes a grounded defeat only after all hard-feasible bindings disprove the assumption", async () => {
  // This request has just one permitted binding, geometrically outside customary
  // reach. A small slice cannot by itself discharge the remaining search stack.
  const { session, measured, journal, head } = await fixture({
    ...trial,
    surfaces: [scene.unsafe],
  });
  let outcome = session.step(1);
  expect(outcome.kind).toBe("Running");
  while (outcome.kind === "Running") outcome = session.step(1);
  expect(outcome).toMatchObject({
    kind: "Witness",
    assignment: { surface: scene.unsafe },
    defaultDefeat: {
      rule: "kit:access",
      effect: "reach",
      roles: { surface: scene.unsafe },
      bindings: { item: scene.chairA },
    },
  });
  expect(measured).toEqual([[scene.unsafe, scene.chairA]]);
  expect(journal.snapshot().head).toEqual(head);
});

it("keeps rule evidence with an earlier ranked witness after checking a different feasible venue", async () => {
  const { session, measured } = await fixture({
    ...trial,
    venues: [scene.tavern, scene.library],
    surfaces: [scene.safe, scene.desk],
    additional: [{ role: "reader", type: "kit:Seat", id: scene.bench }],
    constraints: [
      {
        id: "preferredDesk",
        strength: "soft",
        tier: 0,
        weight: 5,
        op: "kit:same",
        args: [author.ref("surface"), author.ref("reader", ["kit:station"])],
      },
    ],
    options: { captureRuleEffects: true },
  });
  const result = session.step(500);
  expect(measured).toEqual([
    [scene.desk, scene.bench],
    [scene.safe, scene.chairB],
  ]);
  if (result.kind !== "Witness") throw Error("Missing closed ranked witness");
  expect(result.assignment.surface).toBe(scene.desk);
  expect(result.ruleEffects?.map(({ support }) => [support.rule, support.bindings.item])).toEqual([
    ["kit:assign", scene.bench],
    ["kit:interface", scene.bench],
    ["kit:access", scene.bench],
  ]);
});

it("refuses defeat when a sibling has unknown evidence, the role domain is open, or the rule budget runs out", async () => {
  for (const opts of [
    { unmeasuredStation: scene.safe },
    { allStationsKnown: false, surfaces: [scene.unsafe] },
    { options: { ruleLimits: { maxRules: 3, maxMatches: 100, maxEffects: 100 } } },
  ]) {
    const { session } = await fixture({ ...trial, surfaces: [scene.unsafe, scene.safe], ...opts });
    const result = session.step(100);
    if (result.kind !== "Unresolved") throw new Error("An open branch cannot prove default defeat");
    expect(result.reasons).toContain("DefaultDefeatUnproven");
  }
  // An actual positive witness needs no exhaustion proof, even with a sampled domain.
  const witnessed = await fixture({ ...trial, allStationsKnown: false });
  expect(witnessed.session.step(100)).toMatchObject({ kind: "Witness" });
});

it("preserves mandatory evidence, scoped exceptions, and the previous unopted policy", async () => {
  const negative = await fixture({ ...trial, rejectedRelation: true });
  expect(negative.session.step(100)).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/kit:assign/pair"],
  });
  const legacy = await fixture({ customary: true });
  const result = legacy.session.step(100);
  if (result.kind !== "Unresolved") throw new Error("An uninstalled default has no defeat policy");
  expect(result.reasons).toContain("CheckReason:PolicyIntegrationPending");
  await expect(fixture({ tryDefault: true })).rejects.toThrow("installed default effect");
  const direct = await fixture({
    ...trial,
    surfaces: [scene.unsafe],
    additional: [{ role: "focus", type: "kit:Seat", id: scene.chairA }],
    overrides: [
      {
        id: "hardLimit",
        rule: "kit:access",
        effect: "reach",
        selector: { ref: "focus" },
        replacement: author.require(
          "strictLimit",
          "kit:inReach",
          author.ref("surface"),
          author.ref("focus"),
        ),
      },
    ],
  });
  expect(direct.session.step(100)).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/kit:access/reach@hardLimit <- catalog/kit:interface/obligation"],
  });
});

it("defeats just the always-unreachable seat while preserving the other station's grounded default", async () => {
  const siblings = await fixture({
    ...trial,
    surfaces: [scene.safe],
    additional: [{ role: "another", type: "kit:Table", id: scene.unsafe }],
  });
  const result = siblings.session.step(100);
  expect(result).toMatchObject({
    kind: "Witness",
    defaultDefeat: {
      rule: "kit:access",
      effect: "reach",
      roles: { surface: scene.unsafe },
      bindings: { item: scene.chairA },
    },
  });
  expect(siblings.measured).toEqual([
    [scene.unsafe, scene.chairA],
    [scene.safe, scene.chairB],
  ]);
});

it("holds an exception over changed unrelated bindings but never borrows its identity from another venue", async () => {
  // Both venues host the shared surface. Each branch's inventory binds a different seat:
  // the measured, reachable alternative must displace the first false default.
  const different = await fixture({
    ...trial,
    venues: [scene.library, scene.tavern],
    surfaces: [scene.shared],
  });
  expect(different.session.step(100)).toMatchObject({
    kind: "Witness",
    assignment: { venue: scene.tavern },
  });
  // The request-relative (non-formal) pack reads only the surface and member in
  // this effect. An unrelated admissible assignment cannot redefine the same loss.
  const projected = await fixture({
    customary: true,
    tryDefault: true,
    venues: [scene.tavern],
    surfaces: [scene.unsafe],
    additional: [{ role: "unrelated", type: "kit:Seat", id: scene.spare }],
  });
  const witness = projected.session.step(100);
  if (witness.kind !== "Witness") throw Error("Expected an exhausted mandatory model");
  expect(witness.defaultDefeat?.roles).toEqual({ surface: scene.unsafe });
});
