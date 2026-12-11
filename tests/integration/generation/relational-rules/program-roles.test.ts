import { expect, it, vi } from "vitest";
import { author } from "@scenurgy/contracts";
import type { RuleOverrideDraft } from "@scenurgy/contracts";
import type { LogicalObservation } from "@scenurgy/solver";
import { fixture, scene } from "./fixture";

/** The pack's 'surface' formal shadows a request role bound to a building in this case.
 * @param selector - Exact request role for the matched seat receiving the exception.
 * @returns A replacement that checks the actual request's venue and desk relationship.
 */
function exception(selector: string): RuleOverrideDraft {
  return {
    id: "directorException",
    rule: "kit:access",
    effect: "reach",
    selector: { ref: selector },
    replacement: author.require(
      "verifyOwner",
      "kit:hosts",
      author.ref("surface"),
      author.ref("desk"),
    ),
  };
}

it.each([
  [scene.tavern, scene.safe, scene.chairB, "inn", "serviceTable"],
  [scene.library, scene.desk, scene.bench, "branch", "readingDesk"],
])(
  "instantiates one pinned functional rule chain over renamed roles in %s",
  async (venue, surface, seat, building, station) => {
    const { session, measured, journal, head } = await fixture({
      formals: "abstract",
      names: { venue: building, surface: station },
      venue,
      surfaces: [surface],
    });
    expect(session.step(100)).toMatchObject({
      kind: "Witness",
      assignment: { [building]: venue, [station]: surface },
    });
    expect(measured).toEqual([[surface, seat]]);
    expect(journal.snapshot().head).toEqual(head);
  },
);

it("checks every matching owner once, deduplicates aliases, and scopes exceptions by matched identity", async () => {
  const options = {
    formals: "abstract" as const,
    names: { venue: "surface", surface: "desk" },
    surfaces: [scene.unsafe],
    additional: [
      { role: "otherDesk", type: "kit:Table", id: scene.safe },
      { role: "alias", type: "kit:Table", id: scene.safe },
      { role: "rescuedSeat", type: "kit:Seat", id: scene.chairA },
      { role: "ordinarySeat", type: "kit:Seat", id: scene.chairB },
    ],
  };
  // A request alias is a second name for the same physical table. It must
  // not duplicate the measurement or suppress the other station's effect.
  const revised = await fixture({ ...options, overrides: [exception("rescuedSeat")] });
  expect(revised.session.step(100)).toMatchObject({ kind: "Witness" });
  expect(revised.measured).toEqual([[scene.safe, scene.chairB]]);
  const wrong = await fixture({ ...options, overrides: [exception("ordinarySeat")] });
  expect(wrong.session.step(100)).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/kit:access/reach <- catalog/kit:interface/obligation"],
  });
  expect(wrong.measured).toEqual([[scene.unsafe, scene.chairA]]);
});

it("uses the bound record's actual type and rebuilds bindings after a rejected branch", async () => {
  // Both roles were requested as Surface, but only a concrete Table instantiates
  // the narrower pack schema. The accepted second branch must lose the first row.
  const finish = vi.fn<LogicalObservation["finish"]>();
  const trial = await fixture({
    formals: "abstract",
    formalSurfaceType: "kit:Table",
    surfaces: [scene.unsafe, scene.safe],
    options: { instrumentation: { start: () => ({ finish }) } },
  });
  let outcome = trial.session.step(1);
  while (outcome.kind === "Running") outcome = trial.session.step(1);
  expect(outcome).toMatchObject({ kind: "Witness", assignment: { surface: scene.safe } });
  expect(trial.measured).toEqual([
    [scene.unsafe, scene.chairA],
    [scene.safe, scene.chairB],
  ]);
  expect(finish.mock.calls.at(-1)?.[2]?.["scenurgy.solver.program_role_visits"]).toBeGreaterThan(0);
  const unrelated = await fixture({
    formals: "abstract",
    formalSurfaceType: "kit:Table",
    venue: scene.library,
    surfaces: [scene.desk],
  });
  expect(unrelated.session.step(100)).toMatchObject({ kind: "Witness" });
  expect(unrelated.measured).toEqual([]);
});

it("preserves missing evidence and classifies exhausted tuple enumeration separately", async () => {
  const open = await fixture({ formals: "abstract", unknownRelation: true });
  const incomplete = open.session.step(100);
  if (incomplete.kind !== "Unresolved")
    throw new Error("Missing relation evidence must remain unresolved");
  expect(incomplete.reasons).toContain("CheckReason:ConditionalRule");
  const short = await fixture({ formals: "abstract", options: { maxProgramRoleVisits: 1 } });
  const exhausted = short.session.step(100);
  if (exhausted.kind !== "Unresolved") throw new Error("A truncated product cannot prove coverage");
  expect(exhausted.reasons).toContain("CheckReason:ProgramRoleBudget");
  expect(short.measured).toEqual([]);
  await expect(fixture({ formals: "missing" })).rejects.toThrow("Undeclared catalog program role");
  await expect(fixture({ formals: "duplicate" })).rejects.toThrow("Duplicate catalog program role");
  await expect(
    fixture({ formals: "abstract", triggers: [{ rule: "kit:access", effect: "reach" }] }),
  ).rejects.toThrow("nonreplaceable hard effect");
});
