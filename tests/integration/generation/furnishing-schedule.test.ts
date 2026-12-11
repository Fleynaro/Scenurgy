import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { furnishingGeneration, restoreFurnishing } from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { floorFixture } from "./floor-fixture";

const seed = parseWorldSeed(713903);
const signal = new AbortController().signal;

/** @param base - Independently admitted root.
 * @returns Two unrelated service groups with inferred members and reversed lexical order. */
function request(base: GenerationDraft): GenerationDraft {
  const names = ["zebra", "ant"];
  return {
    ...base,
    seed,
    entities: names.map((id) => ({ id, type: p.surface, reuse: "new" as const })),
    constraints: names.map((id) => author.require("use." + id, p.seatedUse, author.ref(id))),
  };
}

it("publishes identical measured floor evidence with reversed worker returns and only probes retained poses on replay", async () => {
  const { genesis, base, operations } = await floorFixture();
  const head = { ...genesis, seed };
  const writer = new WorldJournal(head);
  const baseline = await furnishingGeneration(writer, operations);
  expect(await baseline.handle(request(base), signal)).toMatchObject({ kind: "Committed" });

  const journal = new WorldJournal(head);
  const starts: string[] = [],
    ends: string[] = [];
  const spans: unknown[] = [];
  const observe = (phase: string): OperationObservation => ({
    child: observe,
    finish: (status, reason, attributes) => {
      if (phase === "generation.specialists.execute") spans.push({ status, reason, attributes });
    },
  });
  let proposals = 0,
    active = 0,
    peak = 0,
    release: (() => void) | undefined;
  const delayed: FloorOperations = {
    propose(plan, stop) {
      proposals++;
      return operations.propose(plan, stop);
    },
    async measure(job, stop) {
      const first = starts.length % 2 === 0;
      const wait = first
        ? new Promise<void>((resolve) => {
            release = resolve;
          })
        : undefined;
      const label =
        (job.retained ? "restored/" : job.placement.samples ? "pose/" : "origin/") +
        job.operation.feature;
      starts.push(label);
      peak = Math.max(peak, ++active);
      const result = await operations.measure(job, stop);
      if (wait) await wait;
      ends.push(label);
      active--;
      if (!first) release?.();
      return result;
    },
  };
  const workflows: unknown[] = [];
  const host = await furnishingGeneration(journal, delayed, {
    observe,
    trace({ phase, outcome, detail }) {
      if (phase === "specialist" && outcome === "accepted") workflows.push(detail);
    },
  });
  expect(await host.handle(request(base), signal)).toMatchObject({ kind: "Committed" });
  expect(canonicalJson(journal.captureRootCheckpoint())).toBe(
    canonicalJson(writer.captureRootCheckpoint()),
  );
  expect(spans).toEqual([
    {
      status: "ok",
      reason: "Complete",
      attributes: { "scenurgy.specialists.runs": 11, "scenurgy.specialists.replans": 1 },
    },
  ]);
  expect(workflows).toMatchObject([{ runs: 11, replans: 1 }]);
  expect(workflows[0]).toHaveProperty("jobs.length", 10);
  expect(workflows[0]).toHaveProperty("jobs.0", "installation");
  const restored = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
  expect(await restoreFurnishing(restored, delayed, signal)).toHaveLength(4);
  expect(peak).toBe(2);
  expect(starts.map((value) => value.split("/")[0])).toEqual([
    ...Array<string>(4).fill("origin"),
    ...Array<string>(4).fill("pose"),
    ...Array<string>(4).fill("restored"),
  ]);
  expect(ends).toEqual(starts.map((_, index) => starts[index ^ 1]));
  expect(proposals).toBe(1);
}, 20000); // Two complete publications and a cold recovery build 20 independent reference bodies.

it.each(["abort", "writer"])(
  "drops late origin probes at the %s fence before requesting placement",
  async (mode) => {
    const { genesis, base, operations } = await floorFixture();
    const journal = new WorldJournal({ ...genesis, seed });
    const controller = new AbortController();
    let proposals = 0,
      measurements = 0,
      changed = false;
    const propose: FloorOperations["propose"] = (plan, stop) => {
      proposals++;
      return operations.propose(plan, stop);
    };
    const measure: FloorOperations["measure"] = async (job, stop) => {
      measurements++;
      const result = await operations.measure(job, stop);
      if (!changed) {
        changed = true;
        if (mode === "abort") controller.abort(Error("Floor retired"));
        else journal.acquireWriter();
      }
      return result;
    };
    const host = await furnishingGeneration(journal, { measure, propose }, { maxAttempts: 1 });
    const result = host.handle(request(base), controller.signal);
    if (mode === "abort") await expect(result).rejects.toThrow("Floor retired");
    else expect(await result).toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(measurements).toBe(2);
    expect(proposals).toBe(0);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  },
);
