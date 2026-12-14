import { expect, it, vi } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { DetailResidency } from "@scenurgy/generation";
import type { DetailHost, DetailLease, DetailRef, DetailUnit } from "@scenurgy/generation";

const limits = { maxReads: 50, maxUnits: 12, maxLeases: 4, maxRunning: 1, maxBytes: 200 };
const frame = parseDurableId("frame:one", ""),
  owner = parseDurableId("owner:one", "");
/** @param n - Unique fixture revision. @param requires - Directed dependency references. @returns Small scoped job descriptor. */
function unit(n: number, requires: readonly DetailRef[] = []): DetailUnit {
  return {
    id: parseDurableId("unit:" + String(n), ""),
    recipe: n.toString(16).padStart(64, "0"),
    owner,
    frame,
    maxBytes: 40,
    requires,
  };
}
/** @param stream - Live scheduler. @param roots - Requested recipe refs. @param priority - Demand urgency.
 * @returns The independently releasable lease used by the current test. */
function acquire<T>(
  stream: DetailResidency<T>,
  roots: readonly DetailRef[],
  priority: "required" | "visible" | "prefetch" = "required",
): DetailLease<T> {
  const r = stream.acquire(roots, priority);
  if (r.kind !== "Leased") throw new Error("Expected an admitted lease");
  return r.lease;
}

it("fences a noncooperative late return, retaining worker, bytes, and the exact prerequisite until disposal", async () => {
  const base = unit(1),
    above = unit(2, [base]);
  const disposed: number[] = [];
  const jobs: { finish: (value: { bytes: number; value: number }) => void; signal: AbortSignal }[] =
    [];
  const host: DetailHost<number> = {
    lookup: (id) => (id === base.id ? base : above),
    load: (u, signal, dependencies) => {
      if (u.id === base.id) return Promise.resolve({ bytes: 8, value: 1 });
      expect(dependencies.get(base.id)).toBe(1);
      return new Promise((resolve) => jobs.push({ finish: resolve, signal }));
    },
    dispose: (r) => {
      disposed.push(r.value);
    },
  };
  const stream = new DetailResidency(host, limits);
  const support = acquire(stream, [base]);
  await support.ready;
  const abandon = acquire(stream, [above]);
  await Promise.resolve();
  expect(jobs).toHaveLength(1);
  support.release();
  abandon.release();
  expect(await abandon.ready).toBe("Released");
  expect(jobs[0]?.signal.aborted).toBe(true);
  expect(disposed).toEqual([]); // Even the source consumed by the cancelled worker is retained.
  expect(stream.stats()).toMatchObject({
    units: 2,
    running: 1,
    chargedBytes: 48,
    residentBytes: 8,
  });
  const revisit = acquire(stream, [above]);
  await Promise.resolve();
  expect(stream.stats()).toMatchObject({ units: 3, running: 1, chargedBytes: 88 });
  jobs[0]?.finish({ value: 20, bytes: 7 });
  await Promise.resolve();
  await Promise.resolve();
  expect(jobs).toHaveLength(2);
  expect(disposed).toEqual([20]);
  expect(revisit.read(above)).toBeUndefined();
  jobs[1]?.finish({ value: 21, bytes: 9 });
  expect(await revisit.ready).toBe("Ready");
  expect(revisit.read(above)).toBe(21);
  revisit.release();
  revisit.release();
  expect(disposed).toEqual([20, 21, 1]);
  expect(stream.stats()).toMatchObject({ units: 0, leases: 0, chargedBytes: 0, providerCalls: 3 });
});

it("never starts a partial dependency closure or turns a rejected producer into a ready frontier", async () => {
  const a = unit(1),
    b = unit(2, [a]),
    loop = { ...a, requires: [b] };
  let specs = new Map([a, b].map((u) => [u.id, u]));
  const failure = vi.fn(() => Promise.resolve({ value: "too large", bytes: 41 }));
  const dispose = vi.fn();
  const stream = new DetailResidency(
    { lookup: (key) => specs.get(key), load: failure, dispose },
    { ...limits, maxBytes: 80 },
  );
  expect(stream.acquire([a, b, unit(3)], "visible")).toEqual({
    kind: "Refused",
    reason: "MissingRecipe",
  });
  expect(stream.acquire([{ ...a, recipe: b.recipe }], "required")).toEqual({
    kind: "Refused",
    reason: "IncompatibleRecipe",
  });
  specs.set(a.id, loop);
  expect(stream.acquire([b], "required")).toEqual({ kind: "Refused", reason: "DependencyCycle" });
  specs = new Map([a, b, unit(3)].map((u) => [u.id, u]));
  expect(stream.acquire([b, unit(3)], "required")).toEqual({
    kind: "Refused",
    reason: "BudgetExceeded",
  });
  expect(failure).not.toHaveBeenCalled();
  const demanded = acquire(stream, [b]);
  expect(await demanded.ready).toBe("Failed");
  expect(failure).toHaveBeenCalledTimes(1); // The successor never saw a usable dependency.
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(demanded.read(b)).toBeUndefined();
  demanded.release();
  expect(stream.stats()).toMatchObject({ chargedBytes: 0, units: 0 });
});

it("raises the urgency of a shared prerequisite and refuses a changed pin under a live owner", async () => {
  const low = unit(1),
    shared = unit(2),
    visible = unit(3, [shared]);
  const specs = new Map([low, shared, visible].map((u) => [u.id, u]));
  const calls: string[] = [];
  const finish = vi.fn();
  const stream = new DetailResidency(
    {
      lookup: (id) => specs.get(id),
      load: (unit) => {
        calls.push(unit.id);
        return Promise.resolve({ value: unit.id, bytes: 2 });
      },
      dispose: () => {},
      observe: () => ({ finish }),
    },
    limits,
  );
  const lowLease = acquire(stream, [low, shared], "prefetch");
  const camera = acquire(stream, [visible], "visible");
  expect(await camera.ready).toBe("Ready");
  expect(await lowLease.ready).toBe("Ready");
  expect(calls).toEqual([shared.id, visible.id, low.id]);
  expect(finish).toHaveBeenCalledTimes(3);
  const replacement = { ...shared, recipe: unit(9).recipe };
  specs.set(shared.id, replacement);
  expect(stream.acquire([replacement], "required")).toEqual({
    kind: "Refused",
    reason: "IncompatibleRecipe",
  });
  expect(camera.read(shared)).toBe(shared.id);
  camera.release();
  lowLease.release();
});

it("fences scope closure immediately and resolves it only after an ignoring worker returns", async () => {
  const source = unit(1);
  let complete: (value: { value: number; bytes: number }) => void = () => {
    throw new Error("No worker started");
  };
  const dispose = vi.fn();
  const stream = new DetailResidency<number>(
    {
      lookup: () => source,
      load: () =>
        new Promise<{ value: number; bytes: number }>((resolve) => {
          complete = resolve;
        }),
      dispose,
    },
    limits,
  );
  const lease = acquire(stream, [source]);
  await Promise.resolve();
  const barrier = stream.close();
  expect(stream.close()).toBe(barrier);
  expect(await lease.ready).toBe("Released");
  expect(stream.acquire([source], "required")).toEqual({ kind: "Refused", reason: "RetiredScope" });
  expect(stream.stats()).toMatchObject({ running: 1, units: 1, chargedBytes: 40 });
  complete({ value: 100, bytes: 12 });
  await barrier;
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(stream.stats()).toMatchObject({ running: 0, units: 0, chargedBytes: 0 });
});
