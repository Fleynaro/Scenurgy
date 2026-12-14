import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch, SiteStyle } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { materializeSite, planSite } from "../../../apps/client/compute/site";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { transport } from "../assets/site-transport";
import { inspectMarket, readMarketFinish } from "./market-inspection";
import { contrast, contradictions, localFinish, marketSeed, uniform } from "./market-input";

const stop = new AbortController().signal;
const suffix = "b4d55cdc-856a-403e-a275-5efa8b72a1a6";
const seed = parseWorldSeed(marketSeed);
const author = (input: SiteSketch) =>
  site.author(seed, suffix, new Map([["sketch", canonicalJson(input)]]));

/** @param field - Complete public Standard form, with two roles but no explicit lamp.
 * @returns An isolated attempt through actual catalog resolution. The test
 * transport controls scheduling, not the solver, catalog or geometry reader. */
async function submit(field: SiteSketch) {
  const issued = await author(field);
  const root = await site.genesis(issued);
  const independent = await site.review(issued, canonicalJson(siteDraft(root, field)));
  expect(issued.hash).toBe(independent.hash);
  const recovered = await site.editFields?.recover(issued);
  if (!recovered) throw Error("Admitted fields could not be re-opened");
  expect((await site.author(seed, suffix, recovered)).hash).toBe(issued.hash);
  const kit = await bundledSite();
  expect(root.catalog).toBe(kit.metadata.lock);
  expect(issued.ir?.entities).toHaveLength(2);
  const operations = issued.ir?.constraints.flatMap(({ expression }) =>
    expression.kind === "call" ? [expression.op] : [],
  );
  expect(operations).toEqual(
    expect.arrayContaining([
      "site:palette",
      "site:include",
      "site:coverage",
      "site:density",
      "site:inside",
      "site:paint",
    ]),
  );
  expect(operations).not.toContain("site:at");
  expect(operations).not.toContain("site:count");
  expect(operations).not.toContain("site:servedBy");

  const journal = new WorldJournal(root);
  const initial = journal.snapshot();
  const log = new Telemetry("test.market.author", false);
  const scope = log.start("test.market.project");
  const writer = transport(log);
  let complete = false;
  try {
    const host = await siteGeneration(
      journal,
      (request, signal, prior) =>
        planSite(writer.pool, request, log, log.inject(scope), signal, prior, root.catalog),
      { installation: kit },
    );
    const result = await host.handle(issued.command, stop);
    expect(writer.detached()).toBe(true);
    complete = true;
    return { issued, initial, journal, root, result, packets: writer.sent.length };
  } finally {
    writer.pool.dispose();
    log.finish(scope, complete ? "ok" : "error");
  }
}

/** @param sketch - Same map, density and local concrete member.
 * @param chosen - Intended finish, not copied from the solved assignment.
 * @param sibling - Independent command differing only by the local override.
 * Check indexed materials only after checkpoint recovery. */
async function repaint(sketch: SiteSketch, chosen: SiteStyle, sibling: SiteSketch) {
  const { issued, result, journal, root, packets } = await submit(sketch);
  // Both cases run independently, even when their sibling fails. Prove at
  // the same journal address that only the requested property differs.
  const other = await author(sibling);
  const advanced = sketch === contrast ? issued.ir : other.ir;
  const usual = sketch === contrast ? other.ir : issued.ir;
  if (!advanced || !usual) throw Error("Missing comparative IR");
  expect(other.hash).not.toEqual(issued.hash);
  const changes = advanced.constraints.filter(
    ({ expression }) => expression.kind === "call" && expression.op === "site:finish",
  );
  expect(changes).toMatchObject([
    {
      strength: "hard",
      expression: {
        args: [
          { kind: "role", ref: "unit" },
          { kind: "literal", value: localFinish.period },
          { kind: "literal", value: localFinish.richness },
          { kind: "literal", value: localFinish.hue },
        ],
      },
    },
  ]);
  expect({
    ...advanced,
    constraints: advanced.constraints.filter((c) => !changes.includes(c)),
  }).toEqual(usual);
  expect(result).toMatchObject({ kind: "Committed", outcome: { hash: issued.hash } });
  expect(packets).toBeGreaterThan(0);
  expect(journal.head().revision).toBe(1);
  const reader = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(reader.head().catalog);
  const record = await restoreSite(reader, undefined, kit);
  expect(reader.read().asset(parseDurableId("site:unit", ""))?.recipe).toMatchObject({
    outputType: "built:Shop",
    packageDigest: kit.metadata.packPin("built")?.digest,
  });
  const lamps = inspectMarket(record, kit, chosen);

  const log = new Telemetry("test.market.transfer", false);
  const scope = log.start("test.market.readback");
  const worker = transport(log);
  let complete = false;
  try {
    const actual = [];
    for (const detail of ["near", "far"] as const) {
      const surface = await materializeSite(
        worker.pool,
        record.request,
        record.plan,
        log,
        log.inject(scope),
        stop,
        detail,
        root.catalog,
      );
      expect(surface.detail).toBe(detail);
      actual.push(readMarketFinish(surface, record.plan, chosen, lamps));
    }
    expect(actual[1]).toEqual(actual[0]);
    expect(worker.packets.some((n) => n > 0)).toBe(true);
    expect(worker.detached()).toBe(true);
    complete = true;
  } finally {
    worker.pool.dispose();
    log.finish(scope, complete ? "ok" : "error");
  }
}

it("keeps one advanced shop in a traditional market without losing group duties", async () => {
  await repaint(contrast, localFinish, uniform);
}, 30000);

it("restores the inherited finish when only the local shop override is absent", async () => {
  await repaint(uniform, uniform.style, contrast);
}, 30000);

it.each(contradictions)(
  "does not solve around an incompatible local requirement: %s",
  async (_, field) => {
    const { result, initial, journal, packets } = await submit(field);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(packets).toBe(0);
    expect(journal.head()).toEqual(initial.head);
    expect(journal.read()).toBe(initial.view);
    expect(journal.batches(undefined, 2)).toEqual([]);
  },
  30000,
);
