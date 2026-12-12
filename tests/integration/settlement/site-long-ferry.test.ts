import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { installedConnector, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  installSiteProviders,
  siteGeneration,
  restoreSite,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { altered } from "./site-source";
import { weirStock } from "./weir-fixture";
import { ferryEdition, longFerry } from "./ferry-fixture";
import { measureFerry } from "./ferry-measure";

// Keep a single draw. Disjoint halves of another challenge cannot be
// assembled here. A worker refusal has no geometry to inspect.
it("measures Long Ferry's two signed arms serving three disjoint bands through one crossing", async () => {
  const sender = await installSiteProviders(weirStock);
  const reader = await installSiteProviders([...weirStock].reverse());
  expect(sender).not.toBe(reader);
  for (const kit of [sender, reader]) expect(installedConnector(kit, ferryEdition)).toBe(true);
  const { head, draft, sketch } = longFerry();
  expect(await canonicalHash(draft)).toBe(
    "04506f42a10590f651859dd1fca20f4e43eaf7f157f94c0373a3bc816cb0733f",
  );
  const journal = new WorldJournal(head),
    original = journal.read();
  const before = journal.captureRootCheckpoint();
  const log = new Telemetry("audit.long-ferry", false);
  const event = log.start("audit.long-ferry.publish");
  const io = transport(log, reader);
  let admitted = false;
  const attempts: string[] = [];
  try {
    const host = await siteGeneration(
      journal,
      async (request, stop, old) => {
        expect(old).toBeUndefined();
        expect(request.frontages).toEqual(sketch.frontages);
        const result = await planSite(
          io.pool,
          request,
          log,
          log.inject(event),
          stop,
          old,
          ferryEdition,
          sender,
        );
        attempts.push(
          result.kind === "Unresolved" ? result.reason + ": " + result.detail : result.kind,
        );
        return result;
      },
      { installation: sender },
    );
    const result = await host.handle(canonicalJson(draft), new AbortController().signal);
    if (result.kind !== "Committed") {
      expect(journal.head()).toEqual(before.head);
      expect(journal.read()).toBe(original);
      expect(journal.batches(undefined, 1)).toEqual([]);
      expect(journal.commandReceipts(0, 1)).toEqual([]);
      if (io.sent.length)
        expect(() => journal.captureRootCheckpoint()).toThrow("unresolved command claims");
      throw Error(canonicalJson({ result, attempts }));
    }
    admitted = true;
    expect(attempts).toEqual(["Witness"]);
    expect(io.sent).toHaveLength(1);
    expect(io.detached()).toBe(true);
  } finally {
    io.pool.dispose();
    log.finish(event, admitted ? "ok" : "error");
  }

  const saved = journal.captureRootCheckpoint(),
    ticket = saved.batches[0];
  if (!ticket) throw Error("No original receipt");
  expect(saved.batches).toHaveLength(1);
  expect(saved.receipts).toHaveLength(1);
  const binding = ticket.events.find(
    (e) => e.kind === "Asset.Bind" && e.binding.recipe.outputType === "site:Surface",
  );
  if (!binding || binding.kind !== "Asset.Bind") throw Error("No saved survey");
  const retained = binding.binding.recipe.construction as SiteRecord;
  if (!retained.siteSource) throw Error("No original typed source");
  const { ir } = retained.siteSource;
  expect(await canonicalHash(ir)).toBe(ticket.outcome.hash);
  expect(ir.scope.min).toEqual([-740, -64, 0]);
  expect(ir.scope.max).toEqual([684.5, 256, 333]);
  expect(
    ir.constraints.some(
      (c) => c.expression.kind === "call" && c.expression.op === "precinct:serveAll",
    ),
  ).toBe(false);
  const replay = WorldJournal.recover(head, structuredClone(saved));
  const { request, plan } = await restoreSite(replay, undefined, reader);
  expect(request).toEqual(retained.request);
  expect(plan).toEqual(retained.plan);
  expect(request.frontages).toEqual(sketch.frontages);
  expect(request.samples.every((s) => s.value === 0)).toBe(true);
  expect(request.samples.filter((s) => s.layer === "water")).toHaveLength(1152);
  expect(request.samples.filter((s) => s.layer === "road")).toHaveLength(123);
  const field = planSiteFrontier(request, plan, reader.stock, reader);
  if (field.kind !== "Planned") throw Error(field.detail);
  const measured = measureFerry(request, field, reader);
  // Authored minima total six. Preserve the original observation that
  // this edition reached every optional slot, without pinning addresses.
  expect(measured.pages).toBe(9);

  // Losing the selected wet crossing is not remedied by matching a
  // different road. Change only a detached cold copy, not the original.
  const channel = measured.channel[0] + 36 * measured.channel[1];
  const cut = await altered(saved, (r) => ({
    ...r,
    plan: {
      ...r.plan,
      tiles: r.plan.tiles.map((t, i) => (i === channel ? { ...t, road: false } : t)),
    },
  }));
  const broken = WorldJournal.recover(head, cut);
  await expect(restoreSite(broken, undefined, reader)).rejects.toThrow();
  expect(replay.captureRootCheckpoint()).toEqual(saved);
  expect(journal.captureRootCheckpoint()).toEqual(saved);
}, 12_000);
