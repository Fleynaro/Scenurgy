import { expect, it, vi } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import { planSiteFrontier, SignedPlanTrace } from "@scenurgy/settlement-pack/frontier";
import { installSiteProviders, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { districtWorldPacks, runDistrictWorld } from "./district-combined-world";

/** @param sampleRate - Same diagnostic sampling selector as the production realms.
 * @returns Real Worker spans, with only their methods observed. No generator,
 * transport result, timing, native verification or telemetry parent is mocked. */
function observeSignedPlan(sampleRate = 1) {
  const telemetry = new Telemetry("test.signed-plan-decisions", false, { sampleRate });
  const start = telemetry.start.bind(telemetry);
  const finish = vi.spyOn(telemetry, "finish");
  type Span = ReturnType<Telemetry["start"]>;
  const spans = new Map<Span, () => ReturnType<typeof eventRows>>();
  let parent: Span | undefined;
  function eventRows(rows: readonly Parameters<Span["addEvent"]>[]) {
    return rows.flatMap(([name, attrs]) => {
      if (name !== "site.signed-plan") return [];
      if (!attrs || typeof attrs !== "object" || Array.isArray(attrs) || attrs instanceof Date)
        throw Error("Missing signed diagnostic attributes");
      return [attrs];
    });
  }
  vi.spyOn(telemetry, "start").mockImplementation((name, attrs, parentContext) => {
    const span = start(name, attrs, parentContext);
    if (name === "test.signed-height") parent = span;
    if (name === "site.worker") {
      const observed = vi.spyOn(span, "addEvent");
      spans.set(span, () => eventRows(observed.mock.calls));
    }
    return span;
  });
  return {
    telemetry,
    /** @returns All signed observations that finished under the editor's trace. */
    completed() {
      expect(parent).toBeDefined();
      return [...spans].flatMap(([span, read]) => {
        const events = read();
        if (!events.length) return [];
        expect(events).toHaveLength(1);
        expect(finish).toHaveBeenCalledWith(span, "ok");
        expect(finish.mock.calls.filter(([ended]) => ended === span)).toHaveLength(1);
        expect(span.spanContext().traceId).toBe(parent?.spanContext().traceId);
        const event = events[0];
        expect(event).toBeDefined();
        for (const [key, value] of Object.entries(event ?? {})) {
          // Never disclose commands, coordinates, role IDs, geometry or raw exceptions.
          expect(key).toMatch(/^scenurgy\.site\.signed\.[a-z_]+$/);
          if (key.endsWith(".result")) expect(value).toMatch(/^(Witness|[A-Z][A-Za-z]{0,31})$/);
          else expect(typeof value === "number" && value > 0 && value <= 0xffff).toBe(true);
        }
        return events;
      });
    },
  };
}

it("reopens a measured storey refusal inside the combined World without changing the signed lot", async () => {
  const trace = observeSignedPlan();
  const active = await runDistrictWorld(88032, [2, 3], { telemetry: trace.telemetry });
  expect(active.result, canonicalJson(active.result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect([...new Set(active.trials)]).toEqual([3, 2]);
  const observations = trace.completed();
  expect(
    observations.some(
      (s) =>
        s["scenurgy.site.signed.result"] === "Witness" &&
        "scenurgy.site.signed.stock_proof_declined" in s &&
        "scenurgy.site.signed.alternate_storey_tried" in s &&
        "scenurgy.site.signed.alternate_storey_fit" in s,
    ),
  ).toBe(true);
  const control = await runDistrictWorld(88032, [2, 2]);
  expect(control.result, canonicalJson(control.result)).toMatchObject({ kind: "Committed" });
  const original = await restoreSite(control.journal, undefined, control.kit);
  const snapshot = active.journal.captureRootCheckpoint();
  expect(snapshot.batches).toHaveLength(1);
  expect(snapshot.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(active.genesis, structuredClone(snapshot));
  const independent = await installSiteProviders(districtWorldPacks([]).reverse());
  const published = await restoreSite(cold, undefined, independent);
  expect(independent.metadata.lock).toBe(active.kit.metadata.lock);
  expect(published.request.frontages?.[0]?.floors).toEqual([2, 3]);
  expect(published.plan.districts).toEqual(original.plan.districts);
  expect(published.plan.districts).toMatchObject([
    {
      item: { at: [39, 28], turn: 0, floors: 2, form: "cooperage:workshop" },
      front: [39, 29],
      port: "road:36:29:1:0",
    },
  ]);
  const terrain = published.plan.tiles.map(({ y }) => y);
  expect(Math.max(...terrain) - Math.min(...terrain)).toBeGreaterThan(0.5);
  const field = planSiteFrontier(published.request, published.plan, independent.stock, independent);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(field.sample(39, 29)).toMatchObject({ road: true, port: "road:36:29:1:0" });
  expect(published.plan.placed.filter((p) => p.bay?.owner === "hall")).toHaveLength(3);
  for (const detail of ["near", "far"] as const) {
    const mesh = buildSiteGeometry(
      published.plan,
      detail,
      0,
      published.plan.size,
      undefined,
      independent.stock,
    );
    const parts = mesh.batches.flatMap(({ parts }) => parts);
    for (const owner of ["hall", "desk", "seat", "case"])
      expect(parts.some((span) => span.owner === owner && span.faceCount > 0)).toBe(true);
  }
  expect(cold.captureRootCheckpoint()).toEqual(snapshot);
}, 20000);

it("keeps the previous successful draw byte-exact after cold replay", async () => {
  const original = await runDistrictWorld(88031, [2, 3]);
  expect(original.result, canonicalJson(original.result)).toMatchObject({ kind: "Committed" });
  expect([...new Set(original.trials)]).toEqual([2]);
  const accepted = await restoreSite(original.journal, undefined, original.kit);
  expect(accepted.plan.districts).toMatchObject([
    { item: { at: [39, 28], turn: 1, floors: 2, form: "cooperage:workshop" }, front: [40, 28] },
  ]);
  const archive = original.journal.captureRootCheckpoint();
  expect(await canonicalHash(archive)).toBe(
    "d088699802d011c1b00a2de21355123afe2c582b4c42d74a40bf0dbdba42270e",
  );
  const reader = WorldJournal.recover(original.genesis, structuredClone(archive));
  expect(reader.captureRootCheckpoint()).toEqual(archive);
  expect((await restoreSite(reader, undefined, original.kit)).plan).toEqual(accepted.plan);
}, 15000);

it("never relaxes an exact tall building pin or publishes a prefix", async () => {
  const trace = observeSignedPlan();
  const pinned = await runDistrictWorld(88032, [3, 3], { telemetry: trace.telemetry });
  expect(pinned.result).toMatchObject({ kind: "Unresolved" });
  expect([...new Set(pinned.trials)]).toEqual([3]);
  const observations = trace.completed();
  expect(
    observations.some(
      (s) =>
        "scenurgy.site.signed.stock_proof_declined" in s &&
        "scenurgy.site.signed.exact_storey_fixed" in s,
    ),
  ).toBe(true);
  expect(observations.every((s) => !("scenurgy.site.signed.alternate_storey_fit" in s))).toBe(true);
  expect(pinned.journal.head()).toBe(pinned.before.head);
  expect(pinned.journal.read()).toBe(pinned.before.view);
  expect(pinned.journal.batches(undefined, 2)).toEqual([]);
  expect(pinned.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 25000);

it("distinguishes an enclosed public street from a rejected native parcel", async () => {
  const trace = observeSignedPlan();
  const courses = [
    {
      id: "inside",
      layer: "road",
      vertices: [
        [2, 29],
        [32, 29],
      ],
    },
  ] as const;
  const closed = await runDistrictWorld(88032, [2, 2], { telemetry: trace.telemetry, courses });
  expect(closed.result).toMatchObject({ kind: "Unresolved" });
  expect(closed.trials).toEqual([]);
  expect(closed.journal.head()).toBe(closed.before.head);
  expect(closed.journal.read()).toBe(closed.before.view);
  expect(closed.journal.batches(undefined, 2)).toEqual([]);
  expect(closed.journal.commandReceipts(undefined, 2)).toEqual([]);
  const observations = trace.completed();
  expect(observations.some((s) => "scenurgy.site.signed.no_dry_frontage" in s)).toBe(true);
  expect(observations.every((s) => !("scenurgy.site.signed.stock_proof_declined" in s))).toBe(true);
  const off = observeSignedPlan(0);
  const untraced = await runDistrictWorld(88032, [2, 2], { telemetry: off.telemetry, courses });
  expect(untraced.result).toEqual(closed.result);
  expect(off.completed()).toEqual([]);
}, 20000);

it("bounds the observation ledger without letting its reader change the counts", () => {
  const trace = new SignedPlanTrace();
  for (let i = 0; i <= 0xffff; i++) trace.record("stock_proof_declined");
  trace.record("exact_storey_fixed");
  const output = trace.attributes();
  expect(output).toEqual({
    "scenurgy.site.signed.stock_proof_declined": 0xffff,
    "scenurgy.site.signed.exact_storey_fixed": 1,
  });
  output["scenurgy.site.signed.stock_proof_declined"] = 0;
  expect(trace.attributes()["scenurgy.site.signed.stock_proof_declined"]).toBe(0xffff);
});
