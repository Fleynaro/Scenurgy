import { assert, expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import type { Cell } from "@scenurgy/settlement-pack";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame } from "@scenurgy/settlement-pack/specialists";
import { createFlightRegionalAuthor } from "../../../apps/client/composition/site/flight-region-author";
import { reviewSavedFlightRegion } from "../../../apps/client/composition/site/flight-region-review";
import { restoreSequentialRegions } from "../../../apps/client/composition/site/regional-sequence-read";
import {
  createRegionalPublicationHost,
  regionalPublicationEdition,
  type RegionalPublicationIntent,
} from "../../../apps/client/composition/site/regional-publication";
import { transport } from "../assets/site-transport";
import { eye, near, next, openSequenceSurvey } from "./regional-sequence-fixture";

/** Existing live typed authoring + a real original signed ground source.
 * Test each one-shot delivery independently, never two writers on this timeline. */
it.each(["build", "cancel"] as const)(
  "applies only one explicitly scoped regional publication: %s",
  async (operation) => {
    const { world, kit, root, signal } = await openSequenceSurvey();
    const telemetry = new Telemetry("test.regional-publish", false),
      span = telemetry.start("site.release");
    const lane = transport(telemetry, kit);
    const services = {
      pool: { prepareAfterAdmission: lane.pool },
      telemetry,
      trace: telemetry.inject(span),
    };
    const controller = new AbortController();
    try {
      // The predecessor must be a genuine verified physical pair, not an
      // empty or synthetic occupancy projection offered to the scoped author.
      const author = createFlightRegionalAuthor(world, kit, () => services);
      assert(author);
      const firstEye = () => eye(near);
      const first = await reviewSavedFlightRegion(world, kit, firstEye(), () => services, signal);
      assert(first.kind === "Qualified", JSON.stringify(first));
      const hold = await author.reserve(first, firstEye, signal);
      assert(hold.kind === "Held", JSON.stringify(hold));
      const oldest = await author.build(hold, firstEye, signal);
      assert(oldest.kind === "Built", JSON.stringify(oldest));
      const before = world.captureRootCheckpoint();
      const oldRoad = world.read().asset(oldest.road),
        oldHouse = world.read().asset(oldest.dwelling);
      assert(oldRoad && oldHouse);
      // Only the exact scoped host can turn an explicit release into a delivery.
      // In the cancellation test the author stops as soon as Reserve is durable.
      let owns = operation === "cancel";
      const host = createRegionalPublicationHost(world, kit, services, () => {
        if (operation === "cancel" && world.head().revision === 4) controller.abort();
        return owns;
      });
      const other: Cell = [next[0] + 1, next[1]];
      const intent: RegionalPublicationIntent = {
        edition: regionalPublicationEdition,
        source: before.head,
        edge: [next, other],
        command: parseDurableId("regional-test:explicit-release", ""),
        type: "built:Housing",
        pavementWidthMm: 2500,
      };
      if (operation === "build") {
        const dispatches = lane.sent.length;
        await expect(host.review(intent, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        owns = true;
        for (const source of [
          { ...intent.source, world: parseDurableId("other:world", "") },
          { ...intent.source, catalog: "0".repeat(64) },
          { ...intent.source, writerEpoch: intent.source.writerEpoch + 1 },
          { ...intent.source, commandCursor: intent.source.commandCursor - 1 },
          { ...intent.source, nextSequence: intent.source.nextSequence + 1 },
        ])
          await expect(host.review({ ...intent, source }, signal)).resolves.toEqual({
            kind: "Unresolved",
            reason: "Stale",
          });
        for (const pin of [{ type: "built:Dwelling" }, { pavementWidthMm: 3000 }])
          await expect(host.review({ ...intent, ...pin }, signal)).resolves.toEqual({
            kind: "Refused",
            reason: "HardPin",
          });
        await expect(
          host.review({ ...intent, edge: [next, [next[0], next[1] + 1]] }, signal),
        ).resolves.toEqual({ kind: "Refused", reason: "Scope" });
        expect(lane.sent).toHaveLength(dispatches);
        expect(world.captureRootCheckpoint()).toEqual(before);
      }
      const forward = await host.review(intent, signal);
      assert(forward.kind === "ReviewedRegionalRelease", JSON.stringify(forward));
      if (operation === "build") {
        const reverse = await host.review(
          { ...intent, edge: [other, next], provider: forward.provider },
          signal,
        );
        assert(reverse.kind === "ReviewedRegionalRelease", JSON.stringify(reverse));
        expect(reverse).toEqual(forward);
        expect(reverse.edge).toMatchObject({
          lower: next,
          upper: other,
          cut: other[0] * discoverySide,
        });
        expect(reverse.qualification).toMatch(/^[0-9a-f]{64}$/u);
        await expect(
          host.review({ ...intent, provider: "built:other.exact" }, signal),
        ).resolves.toEqual({
          kind: "Refused",
          reason: "HardPin",
        });
        await expect(host.publish({ ...reverse }, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        // A different host cannot accept a receipt, even if it can inspect the same world.
        await expect(
          createRegionalPublicationHost(world, kit, services, () => true).publish(reverse, signal),
        ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
        expect(world.captureRootCheckpoint()).toEqual(before);
        const built = await host.publish(reverse, signal);
        assert(built.kind === "Built", JSON.stringify(built));
        expect(built.revision).toBe(5);
        expect(world.read().reservationUse(built.road)?.obligation).toBe(built.hold);
        expect(world.read().reservationUse(built.dwelling)?.obligation).toBe(built.hold);
        expect(world.read().asset(built.dwelling)?.recipe.provider).toBe(reverse.provider);
        const checkpoint = world.captureRootCheckpoint();
        await expect(host.publish(forward, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        await expect(host.publish(reverse, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        expect(world.captureRootCheckpoint()).toEqual(checkpoint);
        const recovered = await restoreSequentialRegions(
          WorldJournal.recover(root, checkpoint),
          kit,
          services,
          signal,
        );
        assert(recovered);
        expect(recovered.first.asset.owner).toBe(oldest.road);
        expect(recovered.second.asset.owner).toBe(built.road);
        expect(recovered.second.dwelling.asset.owner).toBe(built.dwelling);
        expect(recovered.second.display.lotPage).toEqual(reverse.page);
      } else {
        const cancelled = await host.publish(forward, controller.signal);
        assert(cancelled.kind === "Reserved", JSON.stringify(cancelled));
        expect(controller.signal.aborted).toBe(true);
        expect(cancelled).toMatchObject({ revision: 4, reason: "Cancelled" });
        expect(world.read().reservation(cancelled.hold)?.verifiedRevision).toBe(4);
        expect(world.read().occupancy(siteFrame, 100).assets).toHaveLength(3);
        const checkpoint = world.captureRootCheckpoint();
        expect(
          checkpoint.batches[3]?.events.every(
            ({ kind }) => kind === "Reservation.Claim" || kind === "Constraint.Append",
          ),
        ).toBe(true);
        expect(checkpoint.head.revision).toBe(4);
        await expect(
          restoreSequentialRegions(WorldJournal.recover(root, checkpoint), kit, services, signal),
        ).resolves.toBeUndefined();
      }
      expect(world.read().asset(oldest.road)).toBe(oldRoad);
      expect(world.read().asset(oldest.dwelling)).toBe(oldHouse);
    } finally {
      lane.pool.dispose();
      span.end();
    }
  },
  90_000,
);
