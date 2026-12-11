import { expect, it } from "vitest";
import { parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import type { Constraint, GenerationIR, Term } from "@scenurgy/contracts";
import { rolePopulations } from "@scenurgy/solver";
import type { Multiplicity } from "@scenurgy/solver";

const id = (name: string) => parseLocalId(name, "");
const durable = (name: string) => parseDurableId(name, "");
const group = (
  name: string,
  min: number,
  max: number,
  members: readonly string[] = [],
): Multiplicity => ({ role: id(name), min, max, members: members.map(id) });
const fact = (name: string, ...roles: string[]): Constraint => ({
  id: id(name),
  strength: "hard",
  expression: {
    kind: "call",
    op: "test:predicate",
    domain: { kind: "boolean" },
    args: roles.map(
      (name): Term => ({
        kind: "role",
        ref: id(name),
        domain: { kind: "entity" },
        owners: [],
        path: [],
      }),
    ),
  },
});
/** The solver consumes normalized roots. A second test suite exercises admission and actual site publication. */
function intent(
  roles: readonly string[],
  constraints: readonly Constraint[],
  seed = 1,
): GenerationIR {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: durable("population:command"),
    world: durable("population:world"),
    timeline: durable("population:timeline"),
    catalog: "test:catalog",
    effectiveSeed: parseWorldSeed(seed),
    context: { setting: "test:setting", continuity: durable("story") },
    scope: { frame: durable("frame"), min: [0, 0, 0], max: [10, 10, 10] },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: roles.map((name) => ({ id: id(name), type: "test:member", reuse: "new" })),
    constraints,
    shapes: {},
    rules: [],
    overrides: [],
  };
}

it("continues after an oversized joint inventory and counts unchanged trailing facts in the 4096 budget", () => {
  const groups = [group("aa", 63, 64), group("cc", 63, 64)];
  const cross = fact("cross", "aa", "cc");
  const initial = rolePopulations(intent(["aa", "cc"], [cross]), groups, 128, 1_000_000).next();
  if (initial.done) throw Error("Expected preferred inventory");
  expect(initial.value.groups.map((g) => g.ids.length)).toEqual([64, 64]);
  expect(initial.value.ir.constraints).toHaveLength(4096);
  const unchanged = fact("unchanged");
  const stream = rolePopulations(intent(["aa", "cc"], [cross, unchanged]), groups, 128, 1_000_000);
  const accepted = [];
  for (let i = 0; i < 3; i++) {
    const next = stream.next();
    if (next.done) throw Error("Missing feasible count vector");
    accepted.push(next.value.groups.map((g) => g.ids.length));
    expect(next.value.ir.constraints.length).toBeLessThanOrEqual(4096);
    expect(next.value.ir.constraints.at(-1)).toBe(unchanged);
  }
  expect(accepted[0]).toEqual([63, 63]);
  expect(accepted).toContainEqual([63, 64]);
  expect(accepted).toContainEqual([64, 63]);
  expect(() => stream.next()).toThrow(/alternatives exceed/u);
});

it("uses distinct grounded members, preserves repeated variables and supports zero under a shared work account", () => {
  const roots = intent(
    ["group", "pin", "other"],
    [fact("self", "group", "group"), fact("peer", "group", "other")],
  );
  const groups = [group("group", 2, 2, ["pin"]), group("other", 0, 1)];
  let charged = 0;
  const proposals = [
    ...rolePopulations(roots, groups, 3, (units) => {
      charged += units;
    }),
  ];
  expect(proposals).toHaveLength(2);
  for (const proposal of proposals) {
    const kept = proposal.groups[0]?.ids;
    expect(kept).toEqual(["pin", "group"]);
    const terms = proposal.ir.constraints.map(({ expression }) =>
      expression.kind === "call"
        ? expression.args.map((a) => (a.kind === "role" ? a.ref : ""))
        : [],
    );
    for (const role of kept ?? []) expect(terms).toContainEqual([role, role]);
    const others = proposal.groups[1]?.ids.length ?? 0;
    expect(terms).toHaveLength(2 + 2 * others);
    expect(new Set(proposal.ir.constraints.map((c) => c.id)).size).toBe(terms.length);
  }
  expect([...rolePopulations(roots, groups, 3, charged)]).toEqual(proposals);
  expect(() => [...rolePopulations(roots, groups, 3, charged - 1)]).toThrow(/work/u);
  expect(roots.entities.map((r) => r.id)).toEqual(["group", "pin", "other"]);
});

it("rejects invalid limits, unknowable membership and oversized minimums before allocating domains", () => {
  const source = intent(["a", "b", "fixed"], []);
  const ordinary = [group("a", 1, 2)];
  for (const [limit, work] of [
    [Number.NaN, 10],
    [2 ** 40, 10],
    [128, Number.NaN],
    [128, Infinity],
    [128, -1],
  ]) {
    expect(() => rolePopulations(source, ordinary, limit ?? 0, work ?? 0).next()).toThrow(
      RangeError,
    );
  }
  for (const groups of [
    [group("a", 1, 2), group("a", 1, 2)],
    [group("a", 0, 2, ["unknown"])],
    [group("a", 0, 2, ["fixed", "fixed"])],
    [group("a", 1, 2, ["fixed"]), group("b", 1, 2, ["fixed"])],
    [group("a", 1, 2, ["b"]), group("b", 0, 2)],
    [group("a", 100, Number.MAX_SAFE_INTEGER), group("b", 70, Number.MAX_SAFE_INTEGER)],
  ]) {
    expect(() => rolePopulations(source, groups, 128, 1_000).next()).toThrow(RangeError);
  }
  const bounded = rolePopulations(source, [group("a", 1, Number.MAX_SAFE_INTEGER)], 3, 64);
  expect(bounded.next().value).toMatchObject({ groups: [{ ids: ["a"] }] });
  expect(() => bounded.next()).toThrow(/alternatives exceed/u);
});
