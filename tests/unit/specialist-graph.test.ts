import fc from "fast-check";
import { expect, it } from "vitest";
import { planSpecialists } from "@scenurgy/generation";
import type { SpecialistJob } from "@scenurgy/generation";

/**
 * Independent small-graph oracle using a transitive closure matrix. It walks
 * the original reads directly and shares no traversal or grouping code with
 * the production adjacency-list implementation.
 *
 * @param jobs - Small graph in numeric index order.
 * @returns Sorted job sets whose members can all reach each other.
 */
function mutualReachability(jobs: readonly SpecialistJob[]): readonly (readonly string[])[] {
  const reach = jobs.map((consumer, index) =>
    jobs.map((producer, other) => index === other || consumer.reads.includes(producer.key)),
  );
  // A path either already existed or becomes possible via the new pivot.
  for (const [pivot, reachFromPivot] of reach.entries()) {
    for (const reachable of reach) {
      if (!reachable[pivot]) continue;
      for (const [target, allowed] of reachFromPivot.entries()) {
        if (allowed) reachable[target] = true;
      }
    }
  }
  const visited = new Set<string>();
  return jobs.flatMap((job, from) => {
    if (visited.has(job.key)) return [];
    const members = jobs.filter(
      (_, to) => reach[from]?.[to] === true && reach[to]?.[from] === true,
    );
    for (const member of members) visited.add(member.key);
    return [members.map((member) => member.key)];
  });
}

it("matches mutual reachability and preserves all inter-group edges under input permutation", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 8 }).chain((size) =>
        fc.array(fc.boolean(), { minLength: size * size, maxLength: size * size }).map((edges) =>
          Array.from(
            { length: size },
            (_, consumer): SpecialistJob => ({
              key: "job" + String(consumer),
              reads: Array.from({ length: size }, (_, producer) => "job" + String(producer)).filter(
                (_, producer) => edges[consumer * size + producer] === true,
              ),
            }),
          ),
        ),
      ),
      (jobs) => {
        const result = planSpecialists(jobs);
        if (result.kind !== "Planned") throw new Error("Closed fixture graph must plan");
        expect(result.groups.map((group) => group.jobs)).toEqual(mutualReachability(jobs));
        expect(result.edges).toBe(jobs.reduce((count, job) => count + job.reads.length, 0));

        // Check both edge directions independently. Collapsing cycles must not
        // invert producer/consumer roles or turn a downstream component ready.
        const groupByJob = new Map(
          result.groups.flatMap((group) => group.jobs.map((job) => [job, group.key])),
        );
        for (const group of result.groups) {
          const prereqs = new Set(
            jobs
              .filter((job) => group.jobs.includes(job.key))
              .flatMap((job) => job.reads.map((read) => groupByJob.get(read)))
              .filter((key) => key !== group.key),
          );
          const dependents = new Set(
            jobs
              .filter(
                (job) =>
                  !group.jobs.includes(job.key) &&
                  job.reads.some((read) => group.jobs.includes(read)),
              )
              .map((job) => groupByJob.get(job.key)),
          );
          expect(group.prerequisites).toEqual([...prereqs].sort());
          expect(group.dependents).toEqual([...dependents].sort());
          expect(group.cyclic).toBe(
            group.jobs.length > 1 ||
              jobs.some((job) => group.jobs.includes(job.key) && job.reads.includes(job.key)),
          );
          expect(result.ready.includes(group.key)).toBe(prereqs.size === 0);
        }
        const reordered = [...jobs]
          .reverse()
          .map((job) => ({ ...job, reads: [...job.reads].reverse() }));
        expect(planSpecialists(reordered)).toEqual(result);
      },
    ),
    { seed: 1729, numRuns: 160 },
  );
});

it("keeps cyclic inputs jointly blocked on external prerequisites and deduplicates their edges", () => {
  const jobs = [
    { key: "cellar", reads: ["terrain", "tunnel", "terrain"] },
    { key: "tunnel", reads: ["cellar", "terrain"] },
    { key: "entry", reads: ["cellar", "tunnel"] },
    { key: "terrain", reads: [] },
    { key: "decor", reads: ["decor"] },
  ];
  expect(planSpecialists(jobs)).toEqual({
    kind: "Planned",
    edges: 7,
    ready: ["decor", "terrain"],
    groups: [
      {
        key: "cellar",
        jobs: ["cellar", "tunnel"],
        cyclic: true,
        prerequisites: ["terrain"],
        dependents: ["entry"],
      },
      { key: "decor", jobs: ["decor"], cyclic: true, prerequisites: [], dependents: [] },
      { key: "entry", jobs: ["entry"], cyclic: false, prerequisites: ["cellar"], dependents: [] },
      {
        key: "terrain",
        jobs: ["terrain"],
        cyclic: false,
        prerequisites: [],
        dependents: ["cellar"],
      },
    ],
  });
});

it("classifies incomplete projections and size limits without exposing a ready plan", () => {
  const options = { limits: { maxJobs: 2, maxReads: 1, maxKeyUnits: 5 } };
  const a = { key: "a", reads: [] };
  expect(planSpecialists([a, a], options)).toEqual({
    kind: "InvalidGraph",
    reason: "DuplicateJob",
    job: "a",
  });
  expect(planSpecialists([{ key: "", reads: [] }], options)).toEqual({
    kind: "InvalidGraph",
    reason: "EmptyJobKey",
  });
  expect(planSpecialists([{ key: "roof", reads: ["wall"] }], options)).toEqual({
    kind: "InvalidGraph",
    reason: "MissingProducer",
    job: "roof",
    producer: "wall",
  });
  expect(planSpecialists([a, a, a], options)).toEqual({
    kind: "BudgetExceeded",
    reason: "JobCount",
  });
  expect(planSpecialists([{ key: "roof", reads: ["wall", "wall"] }], options)).toEqual({
    kind: "BudgetExceeded",
    reason: "ReadCount",
  });
  expect(planSpecialists([{ key: "roof", reads: ["long-key"] }], options)).toEqual({
    kind: "BudgetExceeded",
    reason: "KeyLength",
  });
  expect(() => planSpecialists([], { limits: { ...options.limits, maxReads: 0 } })).toThrow(
    RangeError,
  );
});

it("isolates a failed diagnostics adapter from planning and its original errors", () => {
  const jobs = [{ key: "room", reads: [] }];
  const failedStart = {
    observe: () => {
      throw new Error("start");
    },
  };
  const failedFinish = {
    observe: () => ({
      child: () => {
        throw new Error("unexpected child");
      },
      finish: () => {
        throw new Error("finish");
      },
    }),
  };
  const expected = planSpecialists(jobs);
  expect(planSpecialists(jobs, failedStart)).toEqual(expected);
  expect(planSpecialists(jobs, failedFinish)).toEqual(expected);
  expect(() =>
    planSpecialists(jobs, {
      ...failedFinish,
      limits: { maxJobs: 0, maxReads: 1, maxKeyUnits: 4 },
    }),
  ).toThrow("Invalid specialist graph budget");
});

it("traverses a long dependency chain and reversed walk without growing the JavaScript call stack", () => {
  // Classify the acyclic and cyclic versions of the same chain. An explicit
  // trusted envelope makes the fixture larger than the initial mobile cap.
  const size = 12_000;
  const jobs = Array.from(
    { length: size },
    (_, index): SpecialistJob => ({
      key: String(index).padStart(5, "0"),
      reads: index === 0 ? [] : [String(index - 1).padStart(5, "0")],
    }),
  );
  const limits = { maxJobs: size, maxReads: size, maxKeyUnits: 5 };
  const line = planSpecialists(jobs, { limits });
  if (line.kind !== "Planned") throw new Error("Expected executable chain");
  expect(line.groups).toHaveLength(size);
  expect(line.ready).toEqual(["00000"]);
  const ring = planSpecialists([{ key: "00000", reads: ["11999"] }, ...jobs.slice(1)], { limits });
  if (ring.kind !== "Planned") throw new Error("Expected a single feedback group");
  expect(ring.groups).toHaveLength(1);
  expect(ring.groups[0]?.cyclic).toBe(true);
  expect(ring.groups[0]?.jobs).toHaveLength(size);
});
