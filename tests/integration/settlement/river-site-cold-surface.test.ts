import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it } from "vitest";
import {
  installedRiverSite,
  riverSiteOffers,
  riverSiteOps,
} from "../../../apps/world-host/compatibility/river-site/river-site-design";
import {
  restoreRiverSite,
  riverSiteDraft,
  riverSiteGeneration,
} from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import { openPublicationFixture, publishedPrefix } from "../generation/publication-fence-fixture";
import { measureSweep, sweptSection } from "./river-site-surface-oracle";

describe("cold four-role World: physical footprint readback", () => {
  it.each([
    { setbackM: 8, pair: "a" },
    { setbackM: 24, pair: "b" },
  ])(
    "proves wet clearance and whole supported pavement for alternate $pair",
    async ({ setbackM, pair }) => {
      const signal = new AbortController().signal;
      const { journal, genesis, draft, run } = await openPublicationFixture({
        catalog: async () => (await installedRiverSite()).catalog,
        draft: (head) => riverSiteDraft(head, setbackM),
        open: riverSiteGeneration,
        seed: 41017,
        roles: 4,
      });
      const accepted = await run.handle(draft, signal);
      if (accepted.kind !== "Committed")
        throw new Error(`Expected real successful World.Generate, got ${accepted.kind}`);
      // Throw away the live journal's projections: reconstruction must select one accepted variant
      // using only paired history. No second generator submission, renderer or transient mesh cache.
      const saved = publishedPrefix(journal),
        recovered = WorldJournal.recover(genesis, saved);
      const built = await restoreRiverSite(recovered, signal);
      if (!built) throw new Error("Published geometry did not survive cold reconstruction");
      const { placement, tile, water } = built,
        route = placement.approach;
      expect(placement.pair.key).toBe(pair);
      expect(placement.pair.road).toBe(accepted.outcome.bindings.road);
      expect(placement.pair.plot).toBe(accepted.outcome.bindings.plot);
      expect(water.frame).toBe(tile.frame);
      expect(route.frame).toBe(tile.frame);
      expect(water.cell).toEqual(tile.cell);
      // Probes use the tile-local mesh in metres. Both source cells must actually own frame origin;
      // extending the edition to offset cells needs a true coordinate transform, not a guessed offset.
      expect(tile.cell).toEqual({ x: 0, z: 0 });
      expect(route.stations.length).toBeGreaterThan(1);
      const claim = recovered.read().reservation(riverSiteOffers.claim);
      if (!claim) throw new Error("Missing protected footprint on the cold writer");
      const xs = Array.from(water.indices, (id) => {
        const x = water.positions[3 * id];
        if (x === undefined) throw new Error("Missing referenced water vertex");
        return x;
      });
      // An AABB gap alone is only a lower bound on distance. A real water triangle must also
      // touch that exact eastern line within the lot's Z span, supplying the matching upper bound.
      const east = Math.max(...xs),
        gapM = claim.bounds.min[0] - east;
      expect(gapM).toBe(placement.setbackM);
      expect(gapM).toBeGreaterThanOrEqual(setbackM);
      expect(
        measureSweep(water, {
          minX: east,
          maxX: east,
          minZ: claim.bounds.min[1],
          maxZ: claim.bounds.max[1],
        }).contacts,
      ).toBeGreaterThan(0);
      const departure = route.stations[0];
      if (!departure) throw new Error("Missing admitted road departure");
      if (pair === "a") {
        // Regression control: an earlier design started exactly at the terrace edge (x=28 m).
        // All its centre stations contact the terrain, but its rear cap floats >70 cm. This
        // verifies that the intersection oracle actually distinguishes the defect from a sound reroute.
        const old = sweptSection(
          { xMm: 28000, zMm: departure.zMm },
          departure,
          route.halfWidthMm,
          false,
        );
        expect(departure.yMm / 1000 - measureSweep(tile.geometry, old).lowM).toBeGreaterThan(0.7);
      }
      for (let i = 1; i < route.stations.length; i++) {
        const a = route.stations[i - 1],
          b = route.stations[i];
        if (!a || !b) throw new Error("Missing accepted pavement station");
        expect(b.yMm).toBe(a.yMm); // This edition promises a zero-grade bench, not a banked road.
        const rect = sweptSection(a, b, route.halfWidthMm, i === route.stations.length - 1);
        const probe = measureSweep(tile.geometry, rect);
        expect(probe.areaM2).toBeCloseTo((rect.maxX - rect.minX) * (rect.maxZ - rect.minZ), 10);
        expect(probe.lowM).toBe(a.yMm / 1000);
        expect(probe.highM).toBe(a.yMm / 1000);
        // A side grazing a water triangle is a failure even if their area intersection is zero.
        expect(measureSweep(water, rect).contacts).toBe(0);
      }
      // Confirm the reloaded semantic service sees those same physical owners, not just untyped
      // display labels. Presence is known, while this generator did not close the entire membership.
      const api = await riverSiteGeneration(recovered),
        head = recovered.head();
      for (const [owner, relation, target] of [
        [riverSiteOffers.river, riverSiteOps.channel, riverSiteOffers.land],
        [placement.pair.road, riverSiteOps.approach, placement.pair.plot],
        [placement.pair.plot, riverSiteOps.clear, riverSiteOffers.river],
      ] as const) {
        const membership = await api.handle(
          {
            schemaVersion: 1,
            op: "World.Query",
            world: head.world,
            timeline: head.timeline,
            catalog: head.catalog,
            revision: head.revision,
            selector: { kind: "members", owner, relation, direction: "out" },
          },
          signal,
        );
        if (membership.kind !== "Query") throw new Error("Expected a pinned World.Query result");
        expect(membership.entities.map((entity) => entity.id)).toEqual([target]);
        expect(membership.completeness).toEqual({ kind: "unknown" });
      }
      expect(publishedPrefix(recovered)).toEqual(saved);
    },
  );
});
