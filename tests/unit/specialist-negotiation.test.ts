import { expect, it } from "vitest";
import {
  negotiateSpecialists,
  type SpecialistMethod,
  type SpecialistNetwork,
} from "@scenurgy/generation";

const rejected = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
const row = (
  id: string,
  cost: number,
  value: number,
  reads: string[] = [],
  units = 0,
): SpecialistMethod<number> => ({
  id,
  cost,
  propose(inputs) {
    if (reads.some((key) => !inputs.has(key))) return { kind: "Needs", reads };
    return { kind: "Produced", value, ...(units && { claims: [{ key: "circuit", units }] }) };
  },
  verify: (actual) => actual === value || rejected,
});
const base: SpecialistNetwork<number> = {
  goals: ["a", "b"],
  methods: (key) =>
    key === "source"
      ? [row("existing", 0, 4)]
      : [row("grid", 0, 2, ["source"], 2), row("passive", 1, 0)],
  available: (key) => (key === "circuit" ? 3 : undefined),
  check: () => true,
  maxWork: 1000,
};

it("charges the same measured resource across multiple consumers and drops provisional dependencies", () => {
  const events: string[] = [];
  const solution = negotiateSpecialists({
    ...base,
    trace: ({ job, reason }) => {
      if (reason) events.push(job + reason);
    },
  });
  expect(events).toContain("bRejectedAssignment");
  expect(solution).toMatchObject({ kind: "Witness", branches: 2 });
  if (solution.kind !== "Witness") throw Error("Missing realization");
  expect([...solution.value.choices]).toEqual([
    ["a", "grid"],
    ["source", "existing"],
    ["b", "passive"],
  ]);
  expect(solution.value.usage.get("circuit")).toBe(2);
  const available = () => 4;
  const shared = negotiateSpecialists({ ...base, available });
  expect(shared.kind === "Witness" && shared.value.usage.get("circuit")).toBe(4);
  const vacant = negotiateSpecialists({ ...base, available: () => 0 });
  expect(vacant.kind === "Witness" && [...vacant.value.values]).toEqual([
    ["a", 0],
    ["b", 0],
  ]);
});

it("matches independent exhaustive integer search on 160 different budgets and coupled inequalities", () => {
  for (let seed = 0; seed < 160; seed++) {
    const cap = 1 + (seed % 13),
      demand = seed % 20;
    const order = [0, 1, 2, 3];
    let oracle: number[] | undefined;
    for (const a of order)
      for (const b of order)
        for (const c of order)
          if (a + b + c <= cap && a * 2 + b + c * 3 >= demand && b !== c && !oracle)
            oracle = [a, b, c];
    const answer = negotiateSpecialists({
      ...base,
      goals: seed % 2 ? ["z", "y", "x"] : ["y", "x", "z"],
      methods: () => order.map((n) => row("opt" + String(n), n, n, [], n)).reverse(),
      available: () => cap,
      maxWork: 5000,
      check({ values }) {
        const a = values.get("x") ?? -1,
          b = values.get("y") ?? -1,
          c = values.get("z") ?? -1;
        return (2 * a + b + 3 * c >= demand && b !== c) || rejected;
      },
    });
    if (answer.kind === "Witness") expect([...answer.value.values.values()]).toEqual(oracle);
    else {
      expect(answer.reason).toBe("RejectedAssignment");
      expect(oracle).toBeUndefined();
    }
  }
});

it("breaks only productive cycles, retains uncertainty and fences the last verification", () => {
  const cyclic = (key: string) => [row("recursive", 0, 0, [key])];
  expect(negotiateSpecialists({ ...base, methods: cyclic })).toMatchObject({
    reason: "Unsupported",
  });
  const result = negotiateSpecialists({
    ...base,
    methods: (k) => [...cyclic(k), row("independent", 1, 1)],
  });
  expect(result.kind).toBe("Witness");
  expect(negotiateSpecialists({ ...base, methods: () => [] })).toMatchObject({
    reason: "Unsupported",
  });
  expect(
    negotiateSpecialists({ ...base, available: () => undefined, check: () => rejected }),
  ).toMatchObject({ reason: "IncompleteContext" });
  expect(negotiateSpecialists({ ...base, maxWork: 3 })).toMatchObject({ reason: "BudgetExceeded" });
  const ctl = new AbortController();
  expect(() =>
    negotiateSpecialists({
      ...base,
      signal: ctl.signal,
      check: () => {
        ctl.abort();
        return true;
      },
    }),
  ).toThrow();
  let live = true;
  expect(
    negotiateSpecialists({
      ...base,
      current: () => live,
      check: () => {
        live = false;
        return true;
      },
    }),
  ).toMatchObject({ reason: "Stale" });
  expect(
    negotiateSpecialists({
      ...base,
      methods: () => [{ ...row("bad", 0, 3), verify: () => rejected }],
    }),
  ).toMatchObject({ reason: "RejectedAssignment" });
  expect(() =>
    negotiateSpecialists({ ...base, methods: () => [row("id", 0, 0), row("id", 0, 1)] }),
  ).toThrow(/domain/);
});
