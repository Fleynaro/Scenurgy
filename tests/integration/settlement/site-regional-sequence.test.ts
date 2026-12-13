import { assert, expect, it, vi } from "vitest";
import {
  canonicalHash,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  planarOverlaps,
  planarTicks,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import * as frontier from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteAuthority,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import {
  defaultComputePoolLimits,
  type DeferredComputeJob,
} from "../../../apps/client/compute/compute-pool";
import { isEchoReply, probeSeedDigest } from "../../../apps/client/compute/echo-protocol";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { WorldFault, WorldJournal } from "@scenurgy/world";
import { reserveReviewedSettlement } from "../../../apps/client/composition/settlement-hold";
import { readRegionalReservation } from "../../../apps/client/composition/regional-reservations";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { createFlightRegionalAuthor } from "../../../apps/client/composition/site/flight-region-author";
import {
  readFlightRegionalChoice,
  reviewSavedFlightRegion,
  type FlightRegionReview,
} from "../../../apps/client/composition/site/flight-region-review";
import { regionalSequenceCatalog } from "../../../apps/client/composition/site/regional-sequence.edition";
import { restoreSequentialRegions } from "../../../apps/client/composition/site/regional-sequence-read";
import {
  carryRegionalPrior,
  takeRegionalPrior,
  verifyRegionalPrior,
} from "../../../apps/client/composition/site/regional-sequence-history";
import { regionalPriorEdition } from "../../../apps/client/composition/site/regional-sequence-contract";
import { restoreRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import {
  readPlayerSiteCompanions,
  registration,
} from "../../../apps/client/player/capabilities/site.player";
import { regionalFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import { planCompanionField } from "../../../apps/client/rendering/site/companion-page";
import { inspectRaisedCompanionWindow } from "./raised-companion-window";
import { companionWorkerTransport } from "./companion-worker-transport";

const name = (id: string) => parseDurableId("sequence-check:" + id, "");
const near: Cell = [64_100, -86_000],
  next: Cell = [64_108, -86_000];
const metres = (n: number) => n * 72 - 54;
const eye = ([x, z]: Cell): Vec3 => [metres(x + 0.5), 86, metres(z + 0.5)];

/** Use the installed Composer recipient and ordinary World.Generate. No
 * exact path, pad, plot, provider or known geometry is in the original survey. */
async function openSequenceSurvey() {
  const kit = await siteForLock(regionalSequenceCatalog);
  const uuid = "06cbb94c-094a-4c46-99b1-325f528af387";
  const root = {
    world: parseDurableId("player:world-" + uuid, ""),
    timeline: parseDurableId("player:root-" + uuid, ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(472913),
    catalog: kit.metadata.lock,
  };
  const registered = registration.tools.alternatives.filter(
    ({ catalog }) => catalog === regionalSequenceCatalog,
  );
  expect(registered).toHaveLength(1);
  const [tool] = registered;
  assert(tool);
  expect(
    await tool.capability.genesis({
      seed: root.seed,
      identity: { world: root.world, timeline: root.timeline },
    }),
  ).toMatchObject(root);
  expect(await registration.retained(regionalSequenceCatalog)).toEqual([]);
  const world = new WorldJournal(root);
  const signal = new AbortController().signal;
  const host = await siteGeneration(world, undefined, { installation: kit });
  const initial = siteDraft(root, {
    size: 24,
    cellSize: 4.5,
    relief: 0.53,
    vegetation: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
  });
  const created = await host.handle(
    {
      ...initial,
      shapes: {
        ...initial.shapes,
        country: {
          kind: "volume",
          min: [metres(near[0]), -64, metres(near[1])],
          max: [metres(near[0] + 12), 256, metres(near[1] + 12)],
        },
      },
      constraints: [
        ...initial.constraints,
        {
          id: "continue.housing",
          op: "continuation:region",
          args: [{ shape: "country" }, "built:Housing", 2, 2, 1, 2, 2500],
        },
        { id: "continue.retaining", op: "continuation:retaining", args: [750, 750, 750, 750, 150] },
      ],
    },
    signal,
  );
  assert(created.kind === "Committed", JSON.stringify(created));
  return { world, kit, root, signal, tool };
}

/** Actual supported surfaces in two different regions, explicitly reviewed
 * on *one* timeline. Both pairs use the ordinary F11 journal. */
it("publishes two explicitly reviewed disjoint regional pairs and reopens both cold", async () => {
  const { world, kit, root, signal, tool } = await openSequenceSurvey();
  const telemetry = new Telemetry("test.two-regional-releases", false);
  const span = telemetry.start("one.timeline");
  const pages: string[] = [];
  const lane = transport(telemetry, kit, (reply) => {
    if (!reply || typeof reply !== "object" || !("value" in reply)) return;
    const packet: unknown = reply.value;
    if (
      packet &&
      typeof packet === "object" &&
      "geometry" in packet &&
      "cell" in packet &&
      Array.isArray(packet.cell) &&
      packet.cell.length === 2
    )
      pages.push(packet.cell.map(Number).join(":"));
  });
  const services = {
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  try {
    const point = () => eye(near);
    const author = createFlightRegionalAuthor(world, kit, () => services);
    assert(author);
    const first = await reviewSavedFlightRegion(world, kit, point(), () => services, signal);
    assert(first.kind === "Qualified", JSON.stringify(first));
    const firstHold = await author.reserve(first, point, signal);
    assert(firstHold.kind === "Held", JSON.stringify(firstHold));
    const oldest = await author.build(firstHold, point, signal);
    assert(oldest.kind === "Built", JSON.stringify(oldest));
    expect(oldest.sequence).toBe("review-another");
    const completedFirst = world.captureRootCheckpoint();
    const prev = [world.read().asset(oldest.road), world.read().asset(oldest.dwelling)];
    const previousHold = world.read().reservation(firstHold.reservation);
    assert(previousHold);
    const oldOccupied = world.read().occupancy(siteFrame, 100).reservations;
    await expect(
      reviewSavedFlightRegion(world, kit, point(), () => services, signal),
    ).resolves.toMatchObject({ kind: "Refused", reason: "OverlapsPriorReservation" });
    const nextEye = () => eye(next);
    const retired = await reviewSavedFlightRegion(world, kit, nextEye(), () => services, signal);
    assert(retired.kind === "Qualified", JSON.stringify(retired));
    expect(author.current(retired, nextEye())).toBe(true);
    const crossed = () => eye([next[0] + 1, next[1]]);
    await expect(author.reserve(retired, crossed, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    await expect(author.reserve(retired, nextEye, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    expect(world.captureRootCheckpoint()).toStrictEqual(completedFirst);
    const requested = await reviewSavedFlightRegion(world, kit, nextEye(), () => services, signal);
    assert(requested.kind === "Qualified", JSON.stringify(requested));
    const exact = readFlightRegionalChoice(world, kit, requested);
    assert(exact?.kind === "Subsequent");
    const expected = await new GenerationGateway(
      kit.metadata,
      siteAuthority(world.head(), kit),
    ).admit(exact.reserve.command);
    assert(expected.kind === "Admitted");
    expect(expected.hash).toBe(exact.reserve.hash);
    expect(expected.ir.expectedRevision).toBe(3);
    expect(expected.ir.timeline).toBe(root.timeline);
    expect(world.captureRootCheckpoint()).toStrictEqual(completedFirst);
    await expect(author.reserve({ ...requested }, nextEye, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    await expect(
      reserveReviewedSettlement(world, { ...exact.reserve }, signal),
    ).resolves.toMatchObject({ kind: "Unresolved", reason: "Stale" });
    const secondHold = await author.reserve(requested, nextEye, signal);
    assert(secondHold.kind === "Held", JSON.stringify(secondHold));
    expect(secondHold.revision).toBe(4);
    expect(world.batchAtRevision(4)?.outcome.hash).toBe(exact.reserve.hash);
    expect(world.read().occupancy(siteFrame, 100).assets).toHaveLength(3);
    const reserved = world.captureRootCheckpoint();
    const ensured = reserved.batches[3]?.events;
    assert(ensured);
    const rects = ensured.flatMap((event) =>
      event.kind === "Reservation.Claim" ? [event.reservation.bounds] : [],
    );
    expect(rects.length).toBeGreaterThan(0);
    expect(
      rects.every((r) =>
        oldOccupied.every(
          ({ bounds }) => !planarOverlaps(planarTicks(r, ""), planarTicks(bounds, "")),
        ),
      ),
    ).toBe(true);
    await expect(
      restoreSequentialRegions(WorldJournal.recover(root, reserved), kit, services, signal),
    ).resolves.toBeUndefined();
    await expect(author.build({ ...secondHold }, nextEye, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    expect(world.captureRootCheckpoint()).toStrictEqual(reserved);
    const built = await author.build(secondHold, nextEye, signal);
    assert(built.kind === "Built", JSON.stringify(built));
    expect(built.revision).toBe(5);
    expect(built.sequence).toBe("reopen");
    await expect(
      reviewSavedFlightRegion(world, kit, nextEye(), () => services, signal),
    ).resolves.toMatchObject({ kind: "Refused", reason: "SequenceComplete" });
    expect(world.head().timeline).toBe(root.timeline);
    expect(world.read().asset(oldest.road)).toBe(prev[0]);
    expect(world.read().asset(oldest.dwelling)).toBe(prev[1]);
    expect(world.read().reservation(firstHold.reservation)).toBe(previousHold);
    expect(world.read().occupancy(siteFrame, 100).assets).toHaveLength(5);
    const saved = world.captureRootCheckpoint();
    expect(saved.batches.slice(0, 3)).toEqual(completedFirst.batches);
    expect(saved.receipts.slice(0, 3)).toEqual(completedFirst.receipts);
    const cold = WorldJournal.recover(root, saved).fork(name("readonly"));
    const before = cold.snapshot();
    const previousDeliveries = pages.length;
    const both = await restoreSequentialRegions(cold, kit, services, signal);
    assert(both, "Cold sequence refused fully matched native history");
    expect(both.first.asset.owner).toBe(oldest.road);
    expect(both.first.dwelling.asset.owner).toBe(oldest.dwelling);
    expect(both.second.asset.owner).toBe(built.road);
    expect(both.second.dwelling.asset.owner).toBe(built.dwelling);
    expect(both.second.display.lotPage).toEqual(built.focus);
    expect(both.first.used.obligation).not.toBe(both.second.used.obligation);
    // Two source addresses for each verified pair, once per complete
    // receiver. No second set of unchanged first-pair Worker receipts.
    const expectedPages = [...both.first.display.pages, ...both.second.display.pages].map(
      ({ cell }) => cell.join(":"),
    );
    expect(expectedPages).toHaveLength(4);
    expect(pages.slice(previousDeliveries)).toEqual(expectedPages);
    // Compare each native stream against independent ordinary pair
    // readback. That reader does not request or receive the predecessor handoff.
    for (const [checkpoint, owner, pair] of [
      [completedFirst, oldest.dwelling, both.first],
      [saved, built.dwelling, both.second],
    ] as const) {
      const independent = await restoreRegionalRaisedPair(
        WorldJournal.recover(root, checkpoint),
        kit,
        owner,
        services,
        signal,
      );
      assert(independent);
      expect(pair.asset).toEqual(independent.asset);
      expect(pair.dwelling.asset).toEqual(independent.dwelling.asset);
      expect(pair.levels).toEqual(independent.levels);
      expect(pair.display).toEqual(independent.display);
      expect(pair.native.near).toEqual(independent.native.near);
      expect(pair.native.far).toEqual(independent.native.far);
    }

    for (const body of [both.first, both.second]) {
      expect(body.native.retaining?.plate.collision.indices.length).toBeGreaterThan(0);
      expect(body.native.near.geometry.batches.length).toBeGreaterThan(0);
      expect(body.native.far.contact.indices.length).toBeGreaterThan(0);
      expect(body.display.pages.length).toBeLessThanOrEqual(4);
    }
    expect(cold.snapshot()).toStrictEqual(before);
    expect(world.captureRootCheckpoint()).toStrictEqual(saved);

    const retained = await restoreSite(world, undefined, kit);
    const viewpoints = [];
    for (const focus of [both.first, both.second]) {
      const view = await regionalFlightBookmark(
        root.catalog,
        root.seed,
        retained.request,
        retained.plan,
        focus === both.second ? built.focus : oldest.focus,
        focus.dwelling.asset.pose.position,
      );
      assert(view);
      viewpoints.push(view);
      const player = await continueSaved(saved, view);
      const oldView = player.journal.snapshot();
      expect(player.capability).toBe(tool.capability);
      assert(player.viewpoint);
      const projected = await readPlayerSiteCompanions(player.capability, player.journal, signal, {
        services,
      });
      assert(projected, "Ordinary sequence Continue failed to produce both verified groups");
      expect(projected.members).toHaveLength(6);
      expect(new Set(projected.members.map(({ asset }) => asset.owner))).toEqual(
        new Set([
          both.first.asset.owner,
          both.first.dwelling.asset.owner,
          both.second.asset.owner,
          both.second.dwelling.asset.owner,
        ]),
      );
      await inspectRaisedCompanionWindow(kit, projected, player.viewpoint, root.seed, focus);
      expect(player.journal.snapshot()).toStrictEqual(oldView);
      // A later epoch can't reuse earlier visual or native leases even
      // when no entity or original saved bytes were changed.
      player.journal.acquireWriter();
      expect(projected.current()).toBe(false);
      expect(() => planCompanionField(projected, kit)).toThrow("Foreign signed companion");
    }
    const [firstView, secondView] = viewpoints;
    assert(firstView?.focus && secondView?.focus);
    expect(Math.abs(firstView.focus.x - secondView.focus.x)).toBeGreaterThan(4);
    const incompletePlayer = await continueSaved(reserved, secondView);
    expect(incompletePlayer.capability).toBe(tool.capability);
    expect(
      createFlightRegionalAuthor(incompletePlayer.journal, kit, () => services),
    ).toBeUndefined();
    await expect(
      reviewSavedFlightRegion(incompletePlayer.journal, kit, nextEye(), () => services, signal),
    ).resolves.toMatchObject({ kind: "Refused", reason: "ReadOnlySequence" });
    await expect(
      readPlayerSiteCompanions(incompletePlayer.capability, incompletePlayer.journal, signal, {
        services,
      }),
    ).resolves.toBeUndefined();

    // Cancel as the first second-pair support page arrives: the old
    // pair already completed its one native verification, but no
    // partial result or stale handoff may leave the cold receiver.
    const closed = new AbortController();
    let cancelledPacket = 0;
    const interrupted = transport(telemetry, kit, (packet) => {
      if (!packet || typeof packet !== "object" || !("value" in packet)) return;
      const value: unknown = packet.value;
      if (!value || typeof value !== "object" || !("geometry" in value)) return;
      if (++cancelledPacket === both.first.display.pages.length + 1) closed.abort();
    });
    const waiting = await continueSaved(saved, secondView),
      unchanged = waiting.journal.snapshot();
    try {
      await expect(
        readPlayerSiteCompanions(waiting.capability, waiting.journal, closed.signal, {
          services: { ...services, pool: { prepareAfterAdmission: interrupted.pool } },
        }),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(cancelledPacket).toBe(both.first.display.pages.length + 1);
      expect(waiting.journal.snapshot()).toStrictEqual(unchanged);
    } finally {
      interrupted.pool.dispose();
    }

    // Exercise the operation-only handoff with actual native proof. No
    // view can accept an equal-value copy, an unrelated new hold, or a
    // changed writer epoch. Consumption never authorizes a second reader.
    const isolated = WorldJournal.recover(root, saved);
    const sealedAt = isolated.snapshot();
    const link = {
      edition: regionalPriorEdition,
      birthRevision: 3,
      hold: firstHold.reservation,
      road: oldest.road,
      house: oldest.dwelling,
      witness: both.first.witness.digest,
    } as const;
    const proof = await verifyRegionalPrior(isolated, kit, sealedAt, link, services, signal, true);
    assert(proof?.native);
    const handle = carryRegionalPrior(proof),
      anotherHold = carryRegionalPrior(proof),
      exposed = carryRegionalPrior(proof),
      staleHandle = carryRegionalPrior(proof);
    assert(handle && anotherHold && exposed && staleHandle);
    expect(takeRegionalPrior(isolated, kit, sealedAt, link, { ...handle })).toBeUndefined();
    expect(takeRegionalPrior(isolated, kit, sealedAt, link, handle)).toBe(proof);
    expect(takeRegionalPrior(isolated, kit, sealedAt, link, handle)).toBeUndefined();
    expect(
      takeRegionalPrior(
        isolated,
        kit,
        sealedAt,
        { ...link, hold: secondHold.reservation },
        anotherHold,
      ),
    ).toBeUndefined();
    const otherReceiver = WorldJournal.recover(root, saved);
    expect(
      takeRegionalPrior(otherReceiver, kit, otherReceiver.snapshot(), link, exposed),
    ).toBeUndefined();
    isolated.acquireWriter();
    expect(takeRegionalPrior(isolated, kit, sealedAt, link, staleHandle)).toBeUndefined();

    // Corrupt the *prior* birth witness of an otherwise internally valid
    // checkpoint. Make the document digest self-consistent; an archive
    // still cannot replace the actual measured native co-birth.
    const originalBirth = saved.batches[2];
    assert(originalBirth);
    const events = await Promise.all(
      originalBirth.events.map(async (event) => {
        if (event.kind !== "Constraint.Append") return event;
        const data = { ...event.constraint.data, output: "f".repeat(64) };
        return {
          ...event,
          constraint: { ...event.constraint, data, digest: await canonicalHash(data) },
        };
      }),
    );
    const altered = {
      ...saved,
      batches: [
        ...saved.batches.slice(0, 2),
        { ...originalBirth, events },
        ...saved.batches.slice(3),
      ],
    };
    try {
      const suspect = WorldJournal.recover(root, altered);
      await expect(
        restoreSequentialRegions(suspect, kit, services, signal),
      ).resolves.toBeUndefined();
    } catch (error) {
      if (!(error instanceof WorldFault)) throw error;
      expect(error.code).toBe("InvalidProposal");
    }
    // The source terrain remains signed independently of the old/born
    // journal. An actual transferred Worker page with changed triangles
    // must prevent both cold groups from being released as a complete read.
    let damaged = false;
    const unverifiedTerrain = transport(telemetry, kit, (reply) => {
      if (damaged || !reply || typeof reply !== "object" || !("value" in reply)) return;
      const rows = Array.isArray(reply.value) ? (reply.value as unknown[]) : [reply.value];
      for (const row of rows) {
        if (
          !row ||
          typeof row !== "object" ||
          !("geometry" in row) ||
          !row.geometry ||
          typeof row.geometry !== "object" ||
          !("batches" in row.geometry) ||
          !Array.isArray(row.geometry.batches)
        )
          continue;
        const batch: unknown = row.geometry.batches[0];
        if (
          !batch ||
          typeof batch !== "object" ||
          !("positions" in batch) ||
          !(batch.positions instanceof Float32Array)
        )
          continue;
        batch.positions[1] = Number(batch.positions[1]) + 0.0625;
        damaged = true;
        break;
      }
    });
    try {
      await expect(
        restoreSequentialRegions(
          cold,
          kit,
          {
            ...services,
            pool: { prepareAfterAdmission: unverifiedTerrain.pool },
          },
          signal,
        ),
      ).resolves.toBeUndefined();
      expect(damaged).toBe(true);
      expect(cold.snapshot()).toStrictEqual(before);
      expect(world.captureRootCheckpoint()).toStrictEqual(saved);
    } finally {
      unverifiedTerrain.pool.dispose();
    }
    // A short proof cannot truncate a longer *real* terminal history. The
    // refusal uses the same authoritative journal operations, no padded JSON.
    const tooLong = WorldJournal.recover(root, saved);
    for (let i = saved.head.commandCursor; i < 17; i++) {
      const commandId = name("cancel-" + String(i));
      const intent = { ...root, commandId, hash: await canonicalHash(commandId) };
      const claimed = tooLong.begin(intent, {
        ...root,
        continuity: root.world,
        genesisTypes: [],
        subjectGenesis: [],
        destroyIds: [],
        roles: [],
        relationWrites: [],
      });
      assert(claimed.kind === "Attempt");
      tooLong.cancelCommand(intent, { ...root, commandId }, claimed.attempt);
    }
    expect(tooLong.head().revision).toBe(5);
    expect(tooLong.head().commandCursor).toBe(17);
    await expect(restoreSequentialRegions(tooLong, kit, services, signal)).resolves.toBeUndefined();
  } finally {
    lane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 60_000);

/** The two named camera addresses select distinct seeded 2×2 coarse tiles.
 * Address the received fine pages in that same metric grid, not by buffer
 * ordering or by assuming that a given region owns its neighboring mate. */
const tile = ([x, z]: Cell) => [Math.floor(x / 2), Math.floor(z / 2)].join(":");
const pageTile = ([x, z]: Cell) =>
  tile([
    Math.floor((x * frontier.frontierSide) / discoverySide),
    Math.floor((z * frontier.frontierSide) / discoverySide),
  ]);

function transferredPages(reply: unknown): readonly Cell[] {
  if (!reply || typeof reply !== "object" || !("value" in reply)) return [];
  const rows: unknown[] = Array.isArray(reply.value) ? reply.value : [reply.value];
  return rows.flatMap((entry) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      !("geometry" in entry) ||
      !("cell" in entry) ||
      !Array.isArray(entry.cell) ||
      entry.cell.length !== 2
    )
      return [];
    const x: unknown = entry.cell[0],
      z: unknown = entry.cell[1];
    return typeof x === "number" &&
      typeof z === "number" &&
      Number.isSafeInteger(x) &&
      Number.isSafeInteger(z)
      ? [[x, z] as const]
      : [];
  });
}

it("interleaves two far reviews on one live World without granting competing writes", async () => {
  const { world, kit, signal } = await openSequenceSurvey();
  const initial = world.captureRootCheckpoint();
  const telemetry = new Telemetry("test.concurrent-regional-review", false);
  const span = telemetry.start("one.world.two.demands");
  const deliveries: Cell[] = [];
  // Do not inject a provider: the actual Worker must load the linked edition
  // and use its ordinary single signed source and compact readback lane.
  const lane = transport(telemetry, undefined, (reply) =>
    deliveries.push(...transferredPages(reply)),
  );
  const services = {
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  const author = createFlightRegionalAuthor(world, kit, () => services);
  assert(author);
  const read = (address: Cell, lifetime = signal) =>
    reviewSavedFlightRegion(world, kit, eye(address), () => services, lifetime);
  const reviewed = (result: FlightRegionReview) => {
    assert(result.kind === "Qualified", JSON.stringify(result));
    const choice = readFlightRegionalChoice(world, kit, result);
    assert(choice?.kind === "Initial");
    return { preview: result, layout: choice.selected };
  };

  // Observe without replacing the actual signed geometry operation. While
  // the only Worker terminal result is withheld, a request in the *other*
  // tile must come from its host verifier just before it queues that read.
  const fit = frontier.fitFrontierBlocks;
  const asked = new Set<string>();
  const observation = vi.spyOn(frontier, "fitFrontierBlocks").mockImplementation((...args) => {
    const blocks = fit(...args);
    if (blocks) for (const address of args[1]) asked.add(pageTile(address));
    return blocks;
  });
  async function heldReview(address: Cell, lifetime = signal) {
    const held = lane.holdNext();
    const pending = read(address, lifetime);
    const deliver = await Promise.race([held, pending.then(() => undefined)]);
    assert(deliver, "Review settled without a genuine pending signed terrain result");
    return { pending, deliver };
  }
  async function overlap(first: Cell, second: Cell) {
    const start = lane.sent.length,
      from = deliveries.length;
    const earlier = await heldReview(first);
    asked.clear();
    const later = read(second);
    try {
      await expect.poll(() => asked.has(tile(second)), { timeout: 5000 }).toBe(true);
      expect(lane.sent).toHaveLength(start + 1);
      expect(deliveries).toHaveLength(from);
      expect(world.captureRootCheckpoint()).toStrictEqual(initial);
    } finally {
      earlier.deliver();
    }
    const [a, b] = (await Promise.all([earlier.pending, later])).map(reviewed);
    assert(a && b);
    const addresses = deliveries.slice(from).map((cell) => cell.join(":"));
    const expected = (choice: typeof a) => choice.layout.pages.map(({ cell }) => cell.join(":"));
    const [a1, a2] = expected(a),
      [b1] = expected(b);
    assert(a1 && a2 && b1);
    expect(addresses[0]).toBe(a1);
    // Later demand's first owner receipt arrives before the earlier demand's
    // second, although memoized wire jobs never run out of order on one realm.
    expect(addresses[1]).toBe(b1);
    expect(addresses.indexOf(b1)).toBeLessThan(addresses.indexOf(a2));
    expect([...addresses].sort()).toEqual([...expected(a), ...expected(b)].sort());
    return [a, b] as const;
  }
  try {
    expect(lane.pool.parallelism).toBe(1);
    const [a, b] = await overlap(near, next);
    const [reversedB, reversedA] = await overlap(next, near);
    expect(reversedA).toEqual(a);
    expect(reversedB).toEqual(b);
    expect(a.layout.edgeKey).not.toBe(b.layout.edgeKey);
    expect(a.layout.choice).not.toBe(b.layout.choice);
    for (const { layout } of [a, b]) {
      expect(Math.hypot(...layout.venue.originMm) / 1000).toBeGreaterThan(7_700_000);
      expect(layout.budget.stationReads).toBe(1024);
      expect(layout.budget.candidatePages).toBe(2);
      expect(layout.budget.qualifiedCharge).toBeLessThan(layout.budget.allocatedBytes);
      expect(layout.road.map(({ level }) => level)).toEqual([0, 2]);
      expect(layout.venue.tiers).toHaveLength(2);
    }
    expect(lane.sent.filter((n) => n > 1024)).toHaveLength(1);
    expect(lane.detached()).toBe(true);

    // A different coarse address retires only this exact reviewed receipt.
    // Re-entering does not revive an old approval or write anything.
    const stale = { kind: "Unresolved", reason: "Stale" };
    await expect(author.reserve(a.preview, () => eye(next), signal)).resolves.toEqual(stale);
    await expect(author.reserve(a.preview, () => eye(near), signal)).resolves.toEqual(stale);
    expect(author.current(reversedA.preview, eye(near))).toBe(true);
    expect(world.captureRootCheckpoint()).toStrictEqual(initial);

    // An independently cancelled demand cannot poison the shared source or
    // deliver a selection to the UI; the other physical review still succeeds.
    const closed = new AbortController();
    const retired = await heldReview(next, closed.signal);
    const cancelled = expect(retired.pending).rejects.toMatchObject({ name: "AbortError" });
    asked.clear();
    const survivor = read(near);
    const beforeCancel = lane.sent.length;
    try {
      await expect.poll(() => asked.has(tile(near)), { timeout: 5000 }).toBe(true);
      closed.abort();
    } finally {
      retired.deliver();
    }
    await cancelled;
    expect(reviewed(await survivor)).toEqual(a);
    expect(lane.sent.slice(beforeCancel).every((n) => n <= 1024)).toBe(true);
    expect(world.captureRootCheckpoint()).toStrictEqual(initial);

    // Explicitly approve exactly one original current preview while a rival
    // still has actual terrain in flight. Ordinary F11 is the only writer.
    const rival = await heldReview(next);
    let winning;
    try {
      winning = await author.reserve(reversedA.preview, () => eye(near), signal);
      assert(winning.kind === "Held", JSON.stringify(winning));
      expect(winning.revision).toBe(2);
    } finally {
      rival.deliver();
    }
    await expect(rival.pending).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    expect(author.current(reversedB.preview, eye(next))).toBe(false);
    const once = world.captureRootCheckpoint();
    await expect(author.reserve(reversedB.preview, () => eye(next), signal)).resolves.toEqual(
      stale,
    );
    expect(world.captureRootCheckpoint()).toStrictEqual(once);
    expect(once.batches).toHaveLength(2);
    expect(once.receipts).toHaveLength(2);
    expect(once.batches[0]).toBe(initial.batches[0]);
    expect(world.read().occupancy(siteFrame, 100).assets).toHaveLength(1);
    const retained = await readRegionalReservation(world, winning.reservation, kit.metadata);
    assert(retained);
    expect(retained.proof).toMatchObject({
      scope: { edge: a.layout.edge },
      selected: { qualification: a.layout.digest, choice: a.layout.choice },
    });
  } finally {
    observation.mockRestore();
    lane.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 30_000);

/** Only used to hold the primary realm under a correctly charged portable
 * experiment. This checks pool routing, not region generation. */
function occupyPrimary(
  pool: ReturnType<typeof companionWorkerTransport>["pool"],
  trace: Parameters<Telemetry["extract"]>[0],
  signal: AbortSignal,
) {
  const buffer = new ArrayBuffer(4096);
  const seed = 516_927;
  return pool.submit({
    key: "test.frontier.occupied-primary",
    priority: 0,
    input: { kind: "echo", seed, trace, payload: buffer },
    transfer: [buffer],
    reserveBytes: buffer.byteLength,
    signal,
    decode(result) {
      if (!isEchoReply(result) || result.seed !== seed) throw Error("Foreign slot probe");
      return result;
    },
  });
}

it("measures the exact source and byte barriers to two independent regional planning Workers", async () => {
  const { world, kit, signal } = await openSequenceSurvey();
  const before = world.snapshot();
  const initial = world.captureRootCheckpoint();
  const current = () => world.head() === before.head && world.read() === before.view;
  const telemetry = new Telemetry("test.regional-two-worker-budget", false);
  const span = telemetry.start("one.world.two.realm.budget");
  const trace = telemetry.inject(span);
  const lane = companionWorkerTransport(2, () => {});
  const admissions: { key: string; bytes: number; started: boolean }[] = [];
  // Only this test changes routing eligibility: the real wire inputs, credit,
  // preparation and decoder all stay as in the ordinary reader. It lets the
  // test isolate the byte and cold-memo failures from the primary-realm rule.
  const testPortable = {
    submitDeferred<Result>(job: DeferredComputeJob<Result>) {
      const observed = { key: job.key, bytes: job.reserveBytes, started: false };
      admissions.push(observed);
      return lane.pool.submitDeferred({
        ...job,
        portable: true,
        prepare(lifetime) {
          observed.started = true;
          return job.prepare(lifetime);
        },
      });
    },
  };
  const active = { telemetry, trace, pool: { prepareAfterAdmission: lane.pool } };
  const review = async (address: Cell) => {
    const result = await reviewSavedFlightRegion(world, kit, eye(address), () => active, signal);
    assert(result.kind === "Qualified", JSON.stringify(result));
    const receipt = readFlightRegionalChoice(world, kit, result);
    assert(receipt?.kind === "Initial");
    const page = receipt.selected.pages[0];
    assert(page);
    return { layout: receipt.selected, page };
  };
  try {
    expect(lane.pool.parallelism).toBe(2);
    expect(lane.pool.byteLimit).toBe(defaultComputePoolLimits.bytes);
    const first = await review(near),
      second = await review(next);
    expect(first.layout.choice).not.toBe(second.layout.choice);
    expect(lane.report().workers).toBe(1);
    // Derive both real incident addresses from those unmodified reviews.
    const site = await restoreSite(world, undefined, kit);
    const source = frontier.planSiteFrontier(site.request, site.plan, kit.stock, kit);
    assert(source.kind === "Planned");
    const open = () =>
      openFrontierReader(
        { prepareAfterAdmission: testPortable },
        site.request,
        source,
        telemetry,
        trace,
        kit.metadata.lock,
        undefined,
        undefined,
        current,
      );
    const a = await open(),
      b = await open();
    const compactCredit = 6 * 1024 * 1024 + 2 * 1024;
    /** Neither cold nor already bound pairs fit together, even when the
     * lane is allowed to route portably at the test boundary.
     * @param operation - Actual signed operation under test.
     * @param credit - The unchanged credit reserved while its result is held. */
    async function queueBarrier(operation: "frontier" | "frontier.read", credit: number) {
      const firstJob = lane.dispatched.length,
        submitted = admissions.length;
      const holdFirst = lane.holdNext(operation);
      const aRead = a(first.page.cell, signal);
      const aTerminal = await Promise.race([holdFirst, aRead.then(() => undefined)]);
      assert(aTerminal);
      const bRead = b(second.page.cell, signal);
      try {
        await expect.poll(() => admissions.length, { timeout: 7000 }).toBe(submitted + 2);
        expect(admissions.slice(submitted)).toEqual([
          { key: "site." + operation, bytes: credit, started: true },
          { key: "site." + operation, bytes: credit, started: false },
        ]);
        expect(lane.dispatched).toHaveLength(firstJob + 1);
        expect(lane.report().workers).toBe(1);
      } finally {
        aTerminal.deliver();
      }
      const [aPage, bPage] = await Promise.all([aRead, bRead]);
      expect(await fingerprint(aPage.geometry)).toBe(first.page.hash);
      expect(await fingerprint(bPage.geometry)).toBe(second.page.hash);
      expect(lane.dispatched.slice(firstJob).map(({ thread }) => thread)).toEqual([
        aTerminal.sent.thread,
        aTerminal.sent.thread,
      ]);
    }
    await queueBarrier("frontier", lane.pool.byteLimit);
    await queueBarrier("frontier.read", compactCredit);

    const beforeCompact = admissions.length;
    const stop = new AbortController();
    const reserved = lane.holdNext("echo");
    const echo = occupyPrimary(lane.pool, trace, signal);
    const livePrimary = await Promise.race([reserved, echo.then(() => undefined)]);
    assert(livePrimary);
    const behind = lane.holdNext("frontier.read");
    const retired = b(second.page.cell, stop.signal);
    const cancelled = expect(retired).rejects.toMatchObject({ name: "AbortError" });
    try {
      const bystander = await Promise.race([behind, retired.then(() => undefined)]);
      assert(bystander);
      try {
        expect(lane.report().workers).toBe(2);
        expect(bystander.sent.thread).not.toBe(livePrimary.sent.thread);
        // Bytes now fit: the compact job genuinely ran on the other
        // thread. Its own immutable source has never been bound there.
        expect(admissions.at(-1)).toEqual({
          key: "site.frontier.read",
          bytes: compactCredit,
          started: true,
        });
        expect(bystander.output).toMatchObject({ value: "source-missing" });
      } finally {
        stop.abort();
        bystander.deliver();
      }
      await cancelled;
    } finally {
      livePrimary.deliver();
    }
    expect((await echo).seedDigest).toBe(await probeSeedDigest(516_927));
    expect(admissions).toHaveLength(beforeCompact + 1);
    expect(await fingerprint((await b(second.page.cell, signal)).geometry)).toBe(second.page.hash);
    expect((await review(near)).layout).toEqual(first.layout);
    expect((await review(next)).layout).toEqual(second.layout);
    expect(world.captureRootCheckpoint()).toStrictEqual(initial);
  } finally {
    lane.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 90_000);
