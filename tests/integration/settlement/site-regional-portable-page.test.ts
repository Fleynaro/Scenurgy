import { assert, expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierPacketBytes } from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import {
  defaultComputePoolLimits,
  type DeferredComputeJob,
} from "../../../apps/client/compute/compute-pool";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { packetHash } from "../../../apps/client/compute/site/packet";
import { regionalPageIntent } from "../../../apps/client/compute/site/regional-page-intent";
import {
  record,
  regionalPageCredit,
  regionalPageInputLimits,
  regionalPageOutputBytes,
  regionalPageProfile,
  type SiteJob,
} from "../../../apps/client/compute/site/wire";
import {
  readFlightRegionalChoice,
  reviewSavedFlightRegion,
} from "../../../apps/client/composition/site/flight-region-review";
import { readQualifiedRegionalPage } from "../../../apps/client/composition/site/regional-page";
import { readCurrentRegionalSelection } from "../../../apps/client/composition/site/regional-selection";
import { readRegionalSettlementSource } from "../../../apps/client/composition/settlement-hold";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { transport } from "../assets/site-transport";
import { companionWorkerTransport } from "./companion-worker-transport";
import { eye, near, next, openSequenceSurvey } from "./regional-sequence-fixture";

it("reads two original authorized pages concurrently in separate cold realms without a grant", async () => {
  const { world, kit, signal } = await openSequenceSurvey();
  const initial = world.captureRootCheckpoint();
  const telemetry = new Telemetry("test.portable-regional-page", false);
  const span = telemetry.start("two.cold.realms");
  const trace = telemetry.inject(span);
  // Qualify from the real old route, independent of the completely cold
  // pair of Worker realms that must reproduce the existing measurements.
  const serial = transport(telemetry);
  const real = companionWorkerTransport(2, () => {});
  const charges: number[] = [];
  const observed = {
    submitDeferred<Result>(job: DeferredComputeJob<Result>) {
      charges.push(job.reserveBytes);
      return real.pool.submitDeferred(job);
    },
  };
  const services = (port: typeof observed) => ({
    pool: { prepareAfterAdmission: port },
    telemetry,
    trace,
  });
  const qualified = async (address: Cell) => {
    const answer = await reviewSavedFlightRegion(
      world,
      kit,
      eye(address),
      () => services(serial.pool),
      signal,
    );
    assert(answer.kind === "Qualified", JSON.stringify(answer));
    const choice = readFlightRegionalChoice(world, kit, answer);
    assert(choice?.kind === "Initial");
    const page = choice.selected.pages[0];
    assert(page);
    return { selected: choice.selected, page };
  };
  try {
    const a = await qualified(near),
      b = await qualified(next);
    expect(a.page.cell).not.toEqual(b.page.cell);
    expect(real.pool.byteLimit).toBe(defaultComputePoolLimits.bytes);
    expect(2 * regionalPageCredit).toBeLessThan(real.pool.byteLimit);
    expect(real.dispatched).toHaveLength(0);
    const held = real.holdNext("frontier.regional-page");
    const later = readQualifiedRegionalPage(
      world,
      a.selected,
      a.page.cell,
      services(observed),
      signal,
    );
    await expect.poll(() => real.dispatched.length, { timeout: 7000 }).toBe(1);
    // Launch B once A is posted, *not* after A returns. The scheduler
    // still owns A's actual terminal buffer while B completes first.
    const earlier = readQualifiedRegionalPage(
      world,
      b.selected,
      b.page.cell,
      services(observed),
      signal,
    );
    const firstReceipt = await Promise.race([held, later.then(() => undefined)]);
    assert(firstReceipt);
    try {
      const complete = await earlier;
      assert(complete.kind === "Page", JSON.stringify(complete));
      expect(await fingerprint(complete.block.geometry)).toBe(b.page.hash);
      expect(frontierPacketBytes(complete.block.geometry)).toBe(b.page.size);
      expect(real.log).toHaveLength(1);
      expect(real.log[0]?.thread).not.toBe(firstReceipt.sent.thread);
      expect(new Set(real.dispatched.map(({ thread }) => thread)).size).toBe(2);
      expect(real.dispatched.map(({ op }) => op)).toEqual([
        "frontier.regional-page",
        "frontier.regional-page",
      ]);
      expect(real.dispatched.every(({ input }) => input <= regionalPageInputLimits.maxBytes)).toBe(
        true,
      );
      expect(charges).toEqual([regionalPageCredit, regionalPageCredit]);
    } finally {
      firstReceipt.deliver();
    }
    const complete = await later;
    assert(complete.kind === "Page", JSON.stringify(complete));
    expect(await fingerprint(complete.block.geometry)).toBe(a.page.hash);
    expect(frontierPacketBytes(complete.block.geometry)).toBe(a.page.size);

    const single = await readQualifiedRegionalPage(
      world,
      a.selected,
      a.page.cell,
      services(serial.pool),
      signal,
    );
    assert(single.kind === "Page", JSON.stringify(single));
    expect(serial.pool.parallelism).toBe(1);
    expect(single.block).toEqual(complete.block);

    const count = real.dispatched.length;
    await expect(
      readQualifiedRegionalPage(world, a.selected, b.page.cell, services(observed), signal),
    ).resolves.toEqual({ kind: "Unresolved", reason: "UnsupportedPage" });
    await expect(
      readQualifiedRegionalPage(world, { ...a.selected }, a.page.cell, services(observed), signal),
    ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(real.dispatched).toHaveLength(count);

    // The Worker sees freshly rehashed wire bytes in each negative. It
    // independently rejects changed data, not just a stale outer hash.
    const choice = readCurrentRegionalSelection(world, a.selected);
    assert(choice);
    const original = await readRegionalSettlementSource(world, kit, world.snapshot(), signal);
    assert(original.kind === "Source");
    const intent = regionalPageIntent(choice.scope, world.head(), a.page.cell);
    assert(intent);
    const doc = {
      op: "frontier.regional-page",
      version: regionalPageProfile,
      catalog: kit.metadata.lock,
      recipe: original.carrier.recipe,
      intent,
      intentHash: await canonicalHash(intent),
    };
    const job = async (input: unknown): Promise<SiteJob> => {
      const packet = new TextEncoder().encode(canonicalJson(input)).buffer;
      return {
        kind: "site.work",
        version: 1,
        profile: regionalPageProfile,
        packet,
        hash: await packetHash(packet),
        trace,
      };
    };
    const shifted = { ...intent, cell: b.page.cell };
    await expect(
      executeSiteWork(
        await job({ ...doc, intent: shifted, intentHash: await canonicalHash(shifted) }),
        telemetry,
        signal,
      ),
    ).rejects.toThrow("Foreign regional read scope");
    const changed = structuredClone(doc);
    const construction = changed.recipe.construction;
    assert(
      record(construction) && record(construction.plan) && Array.isArray(construction.plan.tiles),
    );
    const tile: unknown = construction.plan.tiles[0];
    assert(record(tile) && typeof tile.y === "number");
    // Shift one actual original station without replacing the recognized
    // recipe identity. The outer packet digest is newly valid.
    tile.y += 0.0625;
    await expect(executeSiteWork(await job(changed), telemetry, signal)).rejects.toThrow(
      "Changed portable survey",
    );
    const fresh = await job(doc);
    await expect(
      executeSiteWork(
        { ...fresh, packet: new ArrayBuffer(regionalPageInputLimits.maxBytes + 1) },
        telemetry,
        signal,
      ),
    ).rejects.toThrow("exceeds its byte allowance");

    // Adversarial terminal replies can neither claim a different shape nor
    // smuggle a larger buffer. The exact same source stays active afterwards.
    for (const oversized of [false, true]) {
      let modified = false;
      const bad = transport(telemetry, undefined, (raw) => {
        if (
          !record(raw) ||
          !record(raw.value) ||
          !record(raw.value.block) ||
          !record(raw.value.block.geometry) ||
          !Array.isArray(raw.value.block.geometry.batches)
        )
          return;
        const batch: unknown = raw.value.block.geometry.batches[0];
        if (!record(batch) || !(batch.positions instanceof Float32Array)) return;
        if (oversized) batch.positions = new Float32Array(regionalPageOutputBytes);
        else batch.positions[1] = Number(batch.positions[1]) + 0.03125;
        modified = true;
      });
      try {
        await expect(
          readQualifiedRegionalPage(world, a.selected, a.page.cell, services(bad.pool), signal),
        ).resolves.toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
        expect(modified).toBe(true);
      } finally {
        bad.pool.dispose();
      }
    }
    const cancel = new AbortController();
    const stopped = real.holdNext("frontier.regional-page");
    const pending = readQualifiedRegionalPage(
      world,
      a.selected,
      a.page.cell,
      services(observed),
      cancel.signal,
    );
    const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    const cancellation = await stopped;
    cancel.abort();
    cancellation.deliver();
    await rejected;
    expect(world.captureRootCheckpoint()).toStrictEqual(initial);

    const rest = real.holdNext("frontier.regional-page");
    const outdated = readQualifiedRegionalPage(
      world,
      b.selected,
      b.page.cell,
      services(observed),
      signal,
    );
    const arrived = await rest;
    world.acquireWriter();
    arrived.deliver();
    await expect(outdated).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(world.captureRootCheckpoint().batches).toEqual(initial.batches);
    expect(world.captureRootCheckpoint().receipts).toEqual(initial.receipts);
  } finally {
    real.pool.dispose();
    serial.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 75_000);
