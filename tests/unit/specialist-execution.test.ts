import { executeSpecialists } from "@scenurgy/generation";
import type { SpecialistExecutionOptions, SpecialistTask } from "@scenurgy/generation";
import fc from "fast-check";
import { expect, it, vi } from "vitest";

const stop = new AbortController().signal;
const base = { signal: stop, current: () => true };
const output = <T>(value: T) => ({ kind: "Produced" as const, value });
const needs = (...reads: string[]) => ({ kind: "Needs" as const, reads });
const task = (
  key: string,
  reads: string[] = [],
  run: SpecialistTask<number>["run"] = () => output(1),
): SpecialistTask<number> => ({ key, reads, run });
const missing = { kind: "Unresolved", reason: "IncompleteContext" };
const exhausted = { kind: "Unresolved", reason: "BudgetExceeded" };

it("evaluates discovered acyclic reads like a serial numeric recurrence across job orders and capacities", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.integer({ min: 0, max: 65535 }), { maxLength: 16 }),
      fc.integer({ min: 1, max: 6 }),
      async (masks, parallelism) => {
        const expected: number[] = [];
        const key = (i: number) => "node-" + String(i);
        const jobs = masks.map((mask, i) => {
          let total = i + 1;
          const reads: string[] = [];
          for (const [position, value] of expected.entries()) {
            if (mask & (1 << position)) {
              total += value;
              reads.push(key(position));
            }
          }
          expected.push(total);
          // Half of each projection is learned only on the first run.
          return task(
            key(i),
            reads.filter((_, n) => n % 2 === 0),
            async ({ inputs }) => {
              if (i % 2) await Promise.resolve();
              const absent = reads.filter((read) => !inputs.has(read));
              if (absent.length) return needs(...absent);
              expect([...inputs.keys()]).toEqual([...reads].sort());
              return output([...inputs.values()].reduce((sum, part) => sum + part, i + 1));
            },
          );
        });
        const options = { ...base, maxReplans: 16 };
        const serial = await executeSpecialists(jobs, options);
        const parallel = await executeSpecialists([...jobs].reverse(), { ...options, parallelism });
        expect(parallel).toEqual(serial);
        if (parallel.kind !== "Complete") throw Error("Complete acyclic projection rejected");
        expect([...parallel.values.keys()]).toEqual(jobs.map((job) => job.key).sort());
        expect(jobs.map((job) => parallel.values.get(job.key))).toEqual(expected);
      },
    ),
    { seed: 861307, numRuns: 100 },
  );
});

it("drains a bounded wave in key order even when workers finish out of order", async () => {
  const starts: string[] = [],
    ends: string[] = [];
  let active = 0,
    maximum = 0;
  const jobs = ["c", "d", "a", "b"].map((key) =>
    task(key, [], async () => {
      starts.push(key);
      maximum = Math.max(maximum, ++active);
      if (key === "a" || key === "c") await Promise.resolve();
      active--;
      ends.push(key);
      return output(2);
    }),
  );
  const result = await executeSpecialists(jobs, { ...base, parallelism: 2 });
  expect(result).toMatchObject({ kind: "Complete", runs: 4, replans: 0 });
  expect(maximum).toBe(2);
  expect(starts).toEqual(["a", "b", "c", "d"]);
  expect(ends).toEqual(["b", "a", "d", "c"]);
});

it("resumes only suspended consumers, resolving their shared producer and its transitive dependencies once", async () => {
  const source = vi.fn(() => output(7));
  const probe = vi.fn(() => output(2));
  const resolve = vi.fn((key: string) =>
    key === "new"
      ? task("new", ["deep", "source"], ({ inputs }) =>
          output([...inputs.values()].reduce((a, b) => a + b)),
        )
      : task(key, [], probe),
  );
  const reader = (key: string) =>
    task(key, ["source"], ({ inputs }) =>
      inputs.has("new")
        ? output([...inputs.values()].reduce((a, b) => a + b))
        : needs("new", "new"),
    );
  const result = await executeSpecialists([reader("z"), task("source", [], source), reader("a")], {
    ...base,
    resolve,
  });
  expect(result).toEqual({
    kind: "Complete",
    runs: 7,
    replans: 1,
    values: new Map([
      ["z", 16],
      ["a", 16],
      ["source", 7],
      ["new", 9],
      ["deep", 2],
    ]),
  });
  expect(source).toHaveBeenCalledOnce();
  expect(probe).toHaveBeenCalledOnce();
  expect(resolve.mock.calls).toEqual([["new"], ["deep"]]);
});

it("requires an explicit exact joint solve for self reads and cycles discovered during execution", async () => {
  const blocked = vi.fn(() => output(1000));
  const initial = [
    task("a", ["outside"], () => needs("b")),
    task("outside"),
    task("end", ["a", "b"], ({ inputs }) => output([...inputs.values()].reduce((a, b) => a + b))),
    task("b", ["a"], blocked),
  ];
  const unsupported = { kind: "Unresolved", reason: "Unsupported" };
  expect(await executeSpecialists([task("loop", ["loop"], blocked)], base)).toEqual(unsupported);
  expect(await executeSpecialists(initial, base)).toEqual(unsupported);
  const joint: SpecialistExecutionOptions<number>["joint"] = (members, { inputs }) => {
    expect([...inputs]).toEqual([["outside", 1]]);
    expect(members).toEqual([
      { key: "a", reads: ["b", "outside"] },
      { key: "b", reads: ["a"] },
    ]);
    return output(
      new Map([
        ["b", 10],
        ["a", 20],
      ]),
    );
  };
  const result = await executeSpecialists(initial, { ...base, joint });
  expect(result).toMatchObject({ kind: "Complete", runs: 5, replans: 1 });
  if (result.kind === "Complete") expect(result.values.get("end")).toBe(30);
  for (const values of [
    new Map([["a", 2]]),
    new Map([
      ["a", 3],
      ["c", 4],
    ]),
  ]) {
    expect(await executeSpecialists(initial, { ...base, joint: () => output(values) })).toEqual(
      missing,
    );
  }
  expect(
    await executeSpecialists(initial, {
      ...base,
      joint: () => ({ kind: "Unresolved", reason: "SearchExhausted" }),
    }),
  ).toEqual({ kind: "Unresolved", reason: "SearchExhausted" });
  expect(blocked).not.toHaveBeenCalled();
});

it("closes over a newly introduced producer with a back edge and never recursively waits for a worker", async () => {
  const result = await executeSpecialists([task("start", [], () => needs("clearance"))], {
    ...base,
    resolve: (key) => task(key, ["start"]),
    joint: () =>
      output(
        new Map([
          ["start", 2],
          ["clearance", 5],
        ]),
      ),
  });
  expect(result).toMatchObject({ kind: "Complete", runs: 3, replans: 1 });
});

it("fails closed on invalid projections, missing or mismatched producers and feedback without progress", async () => {
  const bad = [task("a", [], () => needs("unknown"))];
  for (const tasks of [
    [task("a", ["unknown"])],
    [task("a"), task("a")],
    bad,
    [task("a", [], () => needs())],
    [task("a", ["b"], () => needs("b")), task("b")],
  ])
    expect(await executeSpecialists(tasks, base)).toEqual(missing);
  expect(await executeSpecialists(bad, { ...base, resolve: () => task("unrelated") })).toEqual(
    missing,
  );
  expect(
    await executeSpecialists([task("a", [], () => needs("b"))], {
      ...base,
      resolve: (key) => task(key, [""]),
    }),
  ).toEqual(missing);
  expect(
    await executeSpecialists(
      [task("a", [], () => ({ kind: "Unresolved", reason: "RejectedAssignment" }))],
      base,
    ),
  ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
});

it("bounds initial and incremental graphs, resumes, repeated reads and nested producer declarations", async () => {
  const jobs = [task("a", [], () => needs("bb"))];
  const limits = { maxJobs: 2, maxReads: 1, maxKeyUnits: 2 };
  const fit = { ...base, limits, maxReplans: 1, maxRuns: 3, resolve: (key: string) => task(key) };
  expect(await executeSpecialists([task("a"), task("b"), task("c")], fit)).toEqual(exhausted);
  expect(await executeSpecialists(jobs, { ...fit, maxReplans: 0 })).toEqual(exhausted);
  expect(await executeSpecialists(jobs, { ...fit, limits: { ...limits, maxKeyUnits: 1 } })).toEqual(
    exhausted,
  );
  expect(await executeSpecialists(jobs, { ...fit, limits: { ...limits, maxJobs: 1 } })).toEqual(
    exhausted,
  );
  expect(await executeSpecialists(jobs, { ...fit, resolve: (key) => task(key, ["a"]) })).toEqual(
    exhausted,
  );
  expect(
    await executeSpecialists(jobs, {
      ...fit,
      limits: { ...limits, maxReads: 2 },
      resolve: (key) => task(key, ["long"]),
    }),
  ).toEqual(exhausted);
  expect(await executeSpecialists([task("a", [], () => needs("b", "b"))], fit)).toEqual(exhausted);
  const exact = [task("a", [], ({ inputs }) => (inputs.size ? output(1) : needs("bb")))];
  expect(await executeSpecialists(exact, fit)).toMatchObject({
    kind: "Complete",
    runs: 3,
    replans: 1,
  });
  expect(await executeSpecialists(exact, { ...fit, maxRuns: 2 })).toEqual(exhausted);
  for (const invalid of [{ parallelism: 0 }, { maxRuns: -1 }, { maxReplans: 1.5 }]) {
    await expect(executeSpecialists(jobs, { ...base, ...invalid })).rejects.toThrow(RangeError);
  }
});

it("discards an entire batch on a stale fence, late cancellation or a failed port, and retires siblings", async () => {
  const later = vi.fn(() => output(5));
  for (const mode of ["stale", "abort", "error"]) {
    const controller = new AbortController();
    let current = true;
    const drained = vi.fn();
    const jobs = [
      task("a", [], async () => {
        await Promise.resolve();
        if (mode === "stale") current = false;
        if (mode === "abort") controller.abort(new Error("expired"));
        if (mode === "error") throw Error("bad worker");
        return output(1);
      }),
      task("b", [], async ({ signal }) => {
        expect(signal).toBe(controller.signal);
        await Promise.resolve();
        await Promise.resolve();
        drained();
        return output(2);
      }),
      task("c", ["a", "b"], later),
    ];
    const result = executeSpecialists(jobs, {
      signal: controller.signal,
      current: () => current,
      parallelism: 2,
    });
    if (mode === "stale") expect(await result).toEqual({ kind: "Unresolved", reason: "Stale" });
    else await expect(result).rejects.toThrow(mode === "abort" ? "expired" : "bad worker");
    expect(drained).toHaveBeenCalledOnce();
  }
  expect(
    await executeSpecialists([task("one", [], later)], { ...base, current: () => false }),
  ).toEqual({ kind: "Unresolved", reason: "Stale" });
  expect(later).not.toHaveBeenCalled();
});

it("keeps graph inputs private and reports only aggregate work under faulty observations", async () => {
  const reads = ["secret"];
  const finish = vi.fn(() => {
    throw Error("telemetry");
  });
  const result = await executeSpecialists(
    [
      task("secret", [], () => {
        reads.push("foreign");
        return output(9);
      }),
      task("target", reads, ({ inputs }) => output(inputs.size)),
    ],
    {
      ...base,
      observe: () => ({
        finish,
        child: () => {
          throw Error("unexpected child");
        },
      }),
    },
  );
  expect(result).toMatchObject({
    kind: "Complete",
    values: new Map([
      ["secret", 9],
      ["target", 1],
    ]),
  });
  expect(finish).toHaveBeenCalledWith("ok", "Complete", {
    "scenurgy.specialists.runs": 2,
    "scenurgy.specialists.replans": 0,
  });
  expect(
    await executeSpecialists([], {
      ...base,
      observe: () => {
        throw Error("observer");
      },
    }),
  ).toMatchObject({ kind: "Complete", runs: 0 });
});

it.each(["abort", "stale"])(
  "stops expanding newly resolved prerequisites after %s",
  async (mode) => {
    let current = true;
    const controller = new AbortController();
    const keys: string[] = [];
    const summaries: string[] = [];
    const result = executeSpecialists([task("request", [], () => needs("first", "second"))], {
      signal: controller.signal,
      current: () => current,
      resolve(key) {
        keys.push(key);
        if (mode === "abort") controller.abort(Error("expired read"));
        else current = false;
        return task(key);
      },
      observe: () => ({
        child: () => {
          throw Error("Unexpected nested span");
        },
        finish(status, reason) {
          summaries.push(status + "/" + String(reason));
        },
      }),
    });
    if (mode === "abort") await expect(result).rejects.toThrow("expired read");
    else expect(await result).toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(keys).toEqual(["first"]);
    expect(summaries).toEqual([mode === "abort" ? "cancelled/Cancelled" : "ok/Stale"]);
  },
);
