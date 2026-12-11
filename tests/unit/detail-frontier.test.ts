import { expect, it, vi } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { DetailFrontier, DetailResidency } from "@scenurgy/generation";
import type { DetailResource, DetailUnit } from "@scenurgy/generation";

/** @param name - Stable scope-local fixture unit. @param digit - Distinct recipe.
 * @returns Verified descriptor for boundary-lifecycle fault injection. */
function unit(name: string, digit: string): DetailUnit {
  const id = parseDurableId(name, "");
  return {
    id,
    owner: id,
    frame: parseDurableId("frame:one", ""),
    recipe: digit.repeat(64),
    maxBytes: 20,
    requires: [],
  };
}
/** @returns A ready origin with a deliberately slow, noncooperative target and one immediately usable target. */
async function setup() {
  const origin = unit("support:initial", "1"),
    slow = unit("support:pending", "2"),
    final = unit("support:alternate", "3");
  const specs = new Map([origin, slow, final].map((u) => [u.id, u]));
  let finishSlow: (resource: DetailResource<string>) => void = () => {
    throw new Error("No job was dispatched");
  };
  const disposed: string[] = [];
  const stream = new DetailResidency<string>(
    {
      lookup: (id) => specs.get(id),
      load: (u) =>
        u.id === slow.id
          ? new Promise((resolve) => {
              finishSlow = resolve;
            })
          : Promise.resolve({ value: u.id, bytes: 5 }),
      dispose: (resource) => {
        disposed.push(resource.value);
      },
    },
    { maxUnits: 4, maxLeases: 3, maxReads: 6, maxRunning: 2, maxBytes: 80 },
  );
  const initial = stream.acquire([origin], "required");
  if (initial.kind !== "Leased") throw new Error("Missing origin");
  await initial.lease.ready;
  const observe = vi.fn();
  const frontier = new DetailFrontier(stream, initial.lease, () => ({ finish: observe }));
  return {
    frontier,
    stream,
    origin,
    slow,
    final,
    observe,
    disposed,
    initial: initial.lease,
    late: () => {
      finishSlow({ bytes: 5, value: slow.id });
    },
  };
}

it("retains current support during prefetch, supersedes delayed verification, and rejects stale completion", async () => {
  const { frontier, stream, origin, slow, final, disposed, late, observe } = await setup();
  const obsolete = vi.fn(() => "Verified" as const);
  const first = frontier.move([slow], obsolete);
  await Promise.resolve();
  expect(frontier.read(origin)).toBe(origin.id);
  expect(stream.stats()).toMatchObject({ running: 1, residentBytes: 5 });
  const second = frontier.move([final], (old, target) =>
    old.read(origin) && target.read(final) ? "Verified" : "Unknown",
  );
  expect(await first).toEqual({ kind: "Stopped", reason: "Superseded" });
  expect(await second).toEqual({ kind: "Advanced" });
  expect(frontier.read(final)).toBe(final.id);
  late();
  await Promise.resolve();
  expect(obsolete).not.toHaveBeenCalled();
  expect(disposed).toEqual([origin.id, slow.id]);
  expect(observe).toHaveBeenCalledTimes(2);
  frontier.close();
  await stream.close();
  expect(stream.stats().chargedBytes).toBe(0);
});

it("holds on missing evidence or budget, and fences cancellation inside the verifier itself", async () => {
  const { frontier, stream, origin, final } = await setup();
  expect(await frontier.move([unit("missing:unit", "4")], () => "Verified")).toEqual({
    kind: "Held",
    reason: "MissingRecipe",
  });
  expect(
    await frontier.move(
      Array.from({ length: 7 }, () => final),
      () => "Verified",
    ),
  ).toEqual({ kind: "Held", reason: "BudgetExceeded" });
  expect(await frontier.move([final], () => "Unknown")).toEqual({
    kind: "Held",
    reason: "Unverified",
  });
  expect(
    await frontier.move([final], () => {
      throw new Error("Failed contact read");
    }),
  ).toEqual({ kind: "Held", reason: "Unverified" });
  expect(await frontier.move([], () => "Verified")).toEqual({
    kind: "Held",
    reason: "EmptyTarget",
  });
  const stop = new AbortController();
  const result = await frontier.move(
    [final],
    () => {
      stop.abort();
      return "Verified";
    },
    stop.signal,
  );
  expect(result).toEqual({ kind: "Stopped", reason: "Cancelled" });
  expect(frontier.read(origin)).toBe(origin.id);
  expect(stream.stats()).toMatchObject({ leases: 1, units: 1 });
  frontier.close();
  expect(await frontier.move([final], () => "Verified")).toEqual({
    kind: "Stopped",
    reason: "Closed",
  });
});

it("refuses a ready lease from another scope and never advances after the original scope is retired", async () => {
  const left = await setup(),
    right = await setup();
  expect(() => new DetailFrontier(left.stream, right.initial)).toThrow("ready initial support");
  await left.stream.close();
  expect(await left.frontier.move([left.final], () => "Verified")).toEqual({
    kind: "Stopped",
    reason: "OriginUnavailable",
  });
  right.frontier.close();
  await right.stream.close();
});
