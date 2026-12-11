import { parseDurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { beforeAll, describe, expect, it } from "vitest";
import {
  crossingDraft,
  crossingGeneration,
  installedCrossing,
  restoreCrossing,
} from "../../../apps/client/crossing/generation";
import { openPublicationFixture, publishedPrefix } from "../generation/publication-fence-fixture";
import { capEastPortal, splitContactDeck } from "./crossing-native-damage";
import {
  crossingChamber,
  surveyCrossingDatum,
  surveyCrossingSupport,
  sweepCrossing,
} from "./crossing-native-route";
import { withNativeContacts } from "../physics/native-contact-chamber";
import type { ChamberBody, ContactQueries, IndexedContact } from "../physics/native-contact-chamber";

const signal = new AbortController().signal;
const foreignCap = parseDurableId("review:closed-bridge-portal", "");
const inside = [-1.125, 0, 1.125] as const;

/** Generate via public World.Generate, recover a new writer from a detached durable prefix,
 * and rebuild the actual site. No planner-owned geometry, mocked approval, submitted route or
 * precomputed contact is passed to Havok. The water medium is passive, never a walkable solid. */
async function coldCrossing() {
  const { genesis, journal, draft, run } = await openPublicationFixture({
    catalog: async () => (await installedCrossing()).catalog,
    open: crossingGeneration,
    draft: crossingDraft,
    seed: 41017,
    roles: 5,
  });
  const commit = await run.handle(draft, signal);
  if (commit.kind !== "Committed") throw Error(`Crossing not committed: ${JSON.stringify(commit)}`);
  const prefix = publishedPrefix(journal),
    cold = WorldJournal.recover(genesis, prefix);
  const projection = await restoreCrossing(cold, signal);
  if (!projection) throw Error("Cold crossing projection missing");
  expect(projection.revision).toBe(1);
  expect(publishedPrefix(cold)).toEqual(prefix);
  const { land, river, west, bridge, east } = commit.outcome.bindings;
  if (
    !land ||
    !river ||
    !west ||
    !bridge ||
    !east ||
    new Set([land, river, west, bridge, east]).size !== 5
  )
    throw Error("Missing or aliased crossing body/medium identities");
  const { site, deck } = projection;
  expect(site.tile.frame).toBe("site:surface");
  return {
    ids: { land, west, bridge, east },
    frame: site.tile.frame,
    terrain: site.tile.geometry,
    west: site.west.collision,
    bridge: deck.collision,
    east: site.east.collision,
  };
}

type Cold = Awaited<ReturnType<typeof coldCrossing>>;

/** @param cold - Only recovered meshes and public owners enter the chamber.
 * @param inspect - Native evidence collector while meshes remain installed together.
 * @param damaged - Optional bridge-only contact substitution or a clearly separate negative body.
 * @returns The collector result; no hidden support/clearance proxies are introduced. */
function inCrossing<T>(
  cold: Cold,
  inspect: (q: ContactQueries) => T,
  damaged: { readonly bridge?: IndexedContact; readonly obstruction?: ChamberBody } = {},
) {
  const bodies: ChamberBody[] = [
    { owner: cold.ids.land, contact: cold.terrain },
    { owner: cold.ids.west, contact: cold.west },
    { owner: cold.ids.bridge, contact: damaged.bridge ?? cold.bridge },
    { owner: cold.ids.east, contact: cold.east },
  ];
  if (damaged.obstruction) bodies.push(damaged.obstruction);
  return withNativeContacts({ ...crossingChamber, frame: cold.frame, bodies }, inspect);
}

describe("cold river crossing against actual registered Havok triangle meshes", () => {
  let cold: Cold;
  // Each case gets a NEW native world; only the immutable cold outputs are shared. Every fault
  // creates separate buffers, so the successful chamber cannot mask resource leakage or mutation.
  beforeAll(async () => {
    cold = await coldCrossing();
  });

  it("carries the upright actor from bank to bank in both directions, including both street joints", async () => {
    await inCrossing(cold, (q) => {
      const floor = surveyCrossingDatum(q, cold.ids);
      for (const lane of sweepCrossing(q, floor, inside)) {
        expect(lane.outbound.kind).toBe("Clear");
        expect(lane.inbound.kind).toBe("Clear");
      }
      const support = surveyCrossingSupport(q, cold.ids, floor);
      expect(support.samples).toBe(705);
      expect(support.failures).toEqual([]);
      // Only 75 mm farther toward either rail: a centre ray still sees an open path, but the
      // real radius must now scrape that side's actual bridge body. A ray pretending to be a
      // swept actor, a missing rail or an overly narrow capsule would all produce a false pass.
      for (const lane of sweepCrossing(q, floor, [-1.2, 1.2])) {
        const z = 32 + lane.offset;
        expect(q.ray([1, floor + 0.91, z], [35, floor + 0.91, z]).kind).toBe("Miss");
        for (const result of [lane.outbound, lane.inbound])
          expect(result).toMatchObject({ kind: "Blocked", initial: false, owner: cold.ids.bridge });
      }
    });
  });

  it("detects a metre of missing span even when render geometry, rails and all horizontal casts still agree", async () => {
    const bridge = splitContactDeck(cold.bridge);
    await inCrossing(
      cold,
      (q) => {
        const floor = surveyCrossingDatum(q, cold.ids);
        for (const lane of sweepCrossing(q, floor, inside)) {
          expect(lane.outbound.kind).toBe("Clear");
          expect(lane.inbound.kind).toBe("Clear");
        }
        const { failures } = surveyCrossingSupport(q, cold.ids, floor);
        // A bogus owner, stale epoch, out-of-bounds cast or lost bank elsewhere is NOT the fault.
        // Every measured transect must miss specifically at mid-channel and nowhere outside the cut.
        expect(failures.filter(({ at }) => at[0] === 16)).toHaveLength(5);
        for (const { hit, at } of failures) {
          expect(hit.kind).toBe("Miss");
          expect(at[0]).toBeGreaterThanOrEqual(15.5);
          expect(at[0]).toBeLessThanOrEqual(16.5);
        }
      },
      { bridge },
    );
  });

  it("returns the injected obstruction at the east joint from both ends, not a generic route refusal", async () => {
    const obstruction = { owner: foreignCap, contact: capEastPortal(cold.west) };
    await inCrossing(
      cold,
      (q) => {
        const floor = surveyCrossingDatum(q, cold.ids);
        // Keep the solid cap 100 mm above the walking surface so the support rays still confirm
        // both native banks and the bridge. They alone must not certify the route as traversable.
        expect(surveyCrossingSupport(q, cold.ids, floor).failures).toEqual([]);
        for (const lane of sweepCrossing(q, floor, inside)) {
          for (const [hit, minFraction, maxFraction] of [
            [lane.outbound, 0.8, 0.87],
            [lane.inbound, 0.1, 0.2],
          ] as const) {
            expect(hit).toMatchObject({ kind: "Blocked", initial: false, owner: foreignCap });
            if (hit.kind !== "Blocked") throw Error("Undetected east-portal cap");
            expect(hit.fraction).toBeGreaterThan(minFraction);
            expect(hit.fraction).toBeLessThan(maxFraction);
          }
        }
      },
      { obstruction },
    );
  });
});
