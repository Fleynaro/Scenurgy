import { defaultInputLimits, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { buildFiniteLayoutProposal } from "@scenurgy/generation";
import type { PlanarReservation } from "@scenurgy/world";
import { expect, it } from "vitest";

/** @param value - Fixture-local caller role. @returns An actual admitted role type, not a cast. */
const role = (value: string) => parseLocalId(value, "/role");
/** @param value - Stable fixture identity. @returns A durable ID distinct from an authoring role. */
const id = (value: string) => parseDurableId("test:" + value, "/id");

const first = id("foundation"),
  second = id("sign"),
  edge = {
    from: second,
    relation: "test:supportedBy",
    to: first,
  };

/** @returns A fresh mutable input: the builder must detach it without freezing caller-owned objects. */
function claim(): PlanarReservation {
  return {
    id: id("claim"),
    frame: id("frame"),
    obligation: id("clearance"),
    owner: first,
    bounds: { min: [0, 1], max: [2, 3] },
    verifiedRevision: 1,
    catalog: "a".repeat(64),
    witness: "d".repeat(64),
  };
}

it("assembles only the explicit topology and preserves alias identity without freezing its source", () => {
  const types = ["test:Support", "test:Anchor"],
    reservation = claim();
  const unique = { id: second, types: ["test:Sign"] };
  const entity = { id: first, types, design: "test:exact" };
  const proposal = buildFiniteLayoutProposal({
    roles: [
      { role: role("foundation"), entity },
      { role: role("landmark"), entity: unique },
      // An alias, not a third object. These reversed types denote the same semantic set.
      { role: role("support"), entity: { ...entity, types: [...types].reverse() } },
    ],
    relations: [edge],
    reservations: [reservation],
  });
  types.pop();
  // The World can now independently decode this exact snapshot even if a provider edits its data.
  expect(proposal.bindings).toEqual({ foundation: first, landmark: second, support: first });
  expect(proposal.events).toEqual([
    { kind: "Entity.Genesis", entity: { ...entity, types: ["test:Anchor", "test:Support"] } },
    { kind: "Entity.Genesis", entity: unique },
    { kind: "Relation.Add", edge },
    { kind: "Reservation.Claim", reservation },
  ]);
  const saved = proposal.events.at(-1);
  if (saved?.kind !== "Reservation.Claim")
    throw Error("Missing receipt-independent claim candidate");
  expect(saved.reservation).not.toBe(reservation);
  expect(Object.isFrozen(saved.reservation.bounds.min)).toBe(true);
  expect(Object.isFrozen(reservation.bounds.min)).toBe(false);
});

it("rejects both duplicate role names and conflicting offers instead of overwriting or unioning them", () => {
  const original = { id: first, types: ["test:Anchor"], design: "test:old" };
  for (const [otherRole, otherEntity] of [
    [role("base"), { ...original, id: second }], // A repeated local variable must not silently rebind.
    [role("other"), { ...original, design: "test:new" }],
    [role("other"), { ...original, types: ["test:Chair"] }],
    [
      role("other"),
      { ...original, subject: { continuity: id("continuity"), subject: "test:Ada" } },
    ],
  ] as const) {
    expect(() =>
      buildFiniteLayoutProposal({
        roles: [
          { role: role("base"), entity: original },
          { role: otherRole, entity: otherEntity },
        ],
        relations: [],
        reservations: [],
      }),
    ).toThrowError(/Duplicate finite layout role|Conflicting finite layout entity declarations/u);
  }
});

it("checks wire count limits before allocating an impossible candidate", () => {
  const row = { role: role("thing"), entity: { id: first, types: ["test:Object"] } };
  const atLimit = Array.from({ length: defaultInputLimits.maxArrayItems }, () => edge);
  // All array positions here are explicit inputs. Identical edges are NOT proof that a caller
  // intended to omit a relation; the writer owns their independent validation.
  for (const assignment of [
    { roles: [], relations: atLimit, reservations: [claim()] },
    { roles: [row], relations: atLimit, reservations: [] },
    {
      roles: Array.from({ length: defaultInputLimits.maxObjectFields + 1 }, () => row),
      relations: [],
      reservations: [],
    },
  ]) {
    expect(() => buildFiniteLayoutProposal(assignment)).toThrowError(
      /exceeds the World (proposal|event) envelope/u,
    );
  }
  expect(buildFiniteLayoutProposal({ roles: [], relations: [], reservations: [] })).toEqual({
    events: [],
    bindings: {},
  });
});
