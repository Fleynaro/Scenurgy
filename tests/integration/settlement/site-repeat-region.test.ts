import { assert, expect, it } from "vitest";
import {
  parseDurableId,
  parseWorldSeed,
  planarOverlaps,
  planarTicks,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { siteDraft, siteFrame, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { reviewSelectedSettlementHold } from "../../../apps/client/composition/settlement-hold";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { createFlightRegionalAuthor } from "../../../apps/client/composition/site/flight-region-author";
import { reviewSavedFlightRegion } from "../../../apps/client/composition/site/flight-region-review";
import { regionalContinuationCatalog } from "../../../apps/client/composition/site/regional-continuation.edition";
import { inspectAdditionalRegionalSettlement } from "../../../apps/client/composition/site/regional-selection";
import { transport } from "../assets/site-transport";

const initial: Cell = [64_100, -86_000],
  other: Cell = [64_100, -85_992];
const metres = (n: number) => n * 72 - 54;
const eye = ([x, z]: Cell): Vec3 => [metres(x + 0.5), 86, metres(z + 0.5)];

/** Authored only the broad repeating role and limits, never either exact
 * lot or road/port. The two actual test regions are 576 m apart far beyond
 * the original local survey. Both proofs require actual dry terrain. */
it("honors one real prior regional pair before measuring a disjoint repeat in either order", async () => {
  const kit = await siteForLock(regionalContinuationCatalog);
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
  const startingWorld = new WorldJournal(root);
  const signal = new AbortController().signal;
  const host = await siteGeneration(startingWorld, undefined, { installation: kit });
  const original = siteDraft(root, {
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
      ...original,
      shapes: {
        ...original.shapes,
        country: {
          kind: "volume",
          min: [metres(initial[0]), -64, metres(initial[1])],
          max: [metres(initial[0] + 12), 256, metres(initial[1] + 12)],
        },
      },
      constraints: [
        ...original.constraints,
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
  const genesis = startingWorld.captureRootCheckpoint();
  const telemetry = new Telemetry("test.disjoint-regional-repeat", false);
  const span = telemetry.start("signed.second.pair");
  const workers = transport(telemetry, kit);
  const services = {
    pool: { prepareAfterAdmission: workers.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  try {
    // Reverse independently recovered test Worlds. The prior pair for one
    // direction is *really published* in that World; the second is never.
    const run = async (first: Cell, next: Cell, checkCold: boolean) => {
      const world = WorldJournal.recover(root, genesis);
      const author = createFlightRegionalAuthor(world, kit, () => services);
      assert(author);
      const firstEye = () => eye(first);
      const preview = await reviewSavedFlightRegion(world, kit, firstEye(), () => services, signal);
      assert(preview.kind === "Qualified", JSON.stringify(preview));
      // Independently confirm the other region is measurable when both
      // regions are empty; compare this with the same real post-write input.
      const fresh = await reviewSavedFlightRegion(world, kit, eye(next), () => services, signal);
      assert(fresh.kind === "Qualified", JSON.stringify(fresh));
      const hold = await author.reserve(preview, firstEye, signal);
      assert(hold.kind === "Held", JSON.stringify(hold));
      const built = await author.build(hold, firstEye, signal);
      assert(built.kind === "Built", JSON.stringify(built));
      const saved = world.captureRootCheckpoint();
      const sent = workers.sent.length;
      // The currently installed live author still fails closed: the old
      // support reader never enrolled a second birth or gave it to F11.
      await expect(
        reviewSavedFlightRegion(world, kit, eye(next), () => services, signal),
      ).resolves.toMatchObject({ kind: "Refused", reason: "IncompleteContext" });
      expect(workers.sent).toHaveLength(sent);
      const additional = await inspectAdditionalRegionalSettlement(
        world,
        kit,
        next,
        services,
        signal,
      );
      assert(additional.kind === "MeasuredReadOnly", JSON.stringify(additional));
      expect(additional.prior).toMatchObject({
        edition: "site:raised-pair-occupancy/v1",
        birthRevision: 3,
        hold: hold.reservation,
        road: { owner: built.road },
        house: { owner: built.dwelling },
      });
      expect(additional.prior.pages.length).toBeGreaterThanOrEqual(1);
      expect(additional.prior.pages.length).toBeLessThanOrEqual(4);
      expect(new Set(additional.prior.pages.map((cell) => cell.join(":"))).size).toBe(
        additional.prior.pages.length,
      );
      expect(additional.candidate).toMatchObject({
        plannedPlots: fresh.planned,
        measuredVenues: fresh.measured,
        venue: { provider: fresh.provider },
      });
      expect(additional.candidate.road).toHaveLength(2);
      expect(additional.candidate.budget.candidatePages).toBeGreaterThan(0);
      expect(additional.candidate.budget.stationReads).toBeGreaterThan(0);
      expect(additional.candidate.budget.candidatePages).toBeLessThanOrEqual(4);
      expect(additional.candidate.budget.qualifiedCharge).toBeLessThanOrEqual(3 * 1024 * 1024);
      expect(additional.candidate.budget.stationReads).toBeLessThanOrEqual(1024);
      expect(world.read().occupancy(siteFrame, 100).assets).toHaveLength(3);
      const nextLot = planarTicks(additional.candidate.venue.use, "");
      for (const { bounds } of world.read().occupancy(siteFrame, 100).reservations)
        expect(planarOverlaps(nextLot, planarTicks(bounds, ""))).toBe(false);
      expect(world.read().asset(built.road)?.recipe.digest).toBe(additional.prior.road.recipe);
      expect(world.read().asset(built.dwelling)?.recipe.digest).toBe(additional.prior.house.recipe);
      await expect(
        reviewSelectedSettlementHold(
          world,
          additional.candidate,
          parseDurableId("repeat-check:cannot-reserve", ""),
          signal,
        ),
      ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
      if (checkCold) {
        const cold = WorldJournal.recover(root, saved).fork(
          parseDurableId("repeat-check:continue", ""),
        );
        const before = cold.snapshot();
        await expect(
          inspectAdditionalRegionalSettlement(cold, kit, next, services, signal),
        ).resolves.toStrictEqual(additional);
        expect(cold.snapshot()).toStrictEqual(before);
        await expect(
          inspectAdditionalRegionalSettlement(world, kit, first, services, signal),
        ).resolves.toEqual({ kind: "Refused", reason: "OverlapsPriorReservation" });
      }
      expect(world.captureRootCheckpoint()).toStrictEqual(saved);
      return { prior: additional.prior, candidate: additional.candidate.retaining?.output };
    };
    const ahead = await run(initial, other, true);
    const back = await run(other, initial, false);
    expect(ahead.prior.terrain).toBe(back.prior.terrain);
    expect(ahead.prior.hold).not.toBe(back.prior.hold);
    expect(ahead.prior.road.owner).not.toBe(back.prior.road.owner);
    expect(ahead.prior.house.owner).not.toBe(back.prior.house.owner);
    // Native road/house tiers and exact aperture/lot match the real F11
    // build made first in the opposite order, not just a role or recipe label.
    expect(ahead.candidate).toBe(back.prior.output);
    expect(back.candidate).toBe(ahead.prior.output);
    expect(
      planarOverlaps(planarTicks(ahead.prior.road.use, ""), planarTicks(back.prior.road.use, "")),
    ).toBe(false);
  } finally {
    workers.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 45_000);
