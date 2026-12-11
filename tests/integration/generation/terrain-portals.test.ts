import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft, Vec3 } from "@scenurgy/contracts";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import { WorldJournal } from "@scenurgy/world";
import {
  installedTerrainPortals,
  terrainPortalDraft,
  terrainPortalGeneration,
  restoreTerrainPortal,
  portalIds,
} from "@scenurgy/world-host/terrain-portals";
import type { PortalDemand } from "@scenurgy/world-host/terrain-portals";
import { describe, expect, it } from "vitest";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { publishedPrefix, staticPublicationCases } from "./publication-fence-fixture";

const west: PortalDemand = { from: [2, 9.5], to: [10, 9.5], widthM: 3, headroomM: 3 };
const south: PortalDemand = { from: [9, 2], to: [9, 11], widthM: 2, headroomM: 2 };
const signal = new AbortController().signal;
async function fresh() {
  const { catalog } = await installedTerrainPortals();
  const genesis = {
    world: parseDurableId("test:rock", ""),
    timeline: parseDurableId("test:main", ""),
    catalog,
    seed: parseWorldSeed(41007),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  return { genesis, journal: new WorldJournal(genesis) };
}

describe("World.Generate: a checked durable terrain opening", () => {
  it.each([
    { axis: "x", demand: west },
    { axis: "z", demand: south },
  ] as const)(
    "reopens and traverses the independently recovered $axis passage without the original request",
    async ({ axis, demand }) => {
      const { genesis, journal } = await fresh(),
        draft = terrainPortalDraft(journal.head(), demand);
      // Local role/shape/constraint spelling is not an ID understood by the physical materializer.
      const renamed: GenerationDraft = {
        ...draft,
        entities: [{ id: "mine", type: portalIds.type, reuse: "new" }],
        shapes: { myOwnPath: { kind: "path", vertices: [demand.from, demand.to] } },
        constraints: [
          {
            id: "opening",
            op: portalIds.operation,
            args: [
              { ref: "mine" },
              { shape: "myOwnPath" },
              { value: 100 * demand.widthM, unit: "cm" },
              { value: demand.headroomM, unit: "m" },
            ],
          },
        ],
      };
      const coordinator = await terrainPortalGeneration(journal);
      const result = await coordinator.handle(canonicalJson(renamed), signal);
      expect(result).toMatchObject({
        kind: "Committed",
        outcome: { revision: 1, bindings: { mine: portalIds.owner } },
      });
      const prefix = publishedPrefix(journal);
      expect(prefix.batches[0]?.events.map((e) => e.kind)).toEqual([
        "Entity.Genesis",
        "Reservation.Claim",
        "Asset.Bind",
      ]);
      const cold = WorldJournal.recover(genesis, prefix),
        actual = await restoreTerrainPortal(cold, signal);
      if (!actual) throw Error("No recovered portal from paired durable history");
      expect(actual.placement).toEqual(demand);
      expect(actual.actualPath).toEqual({ kind: "path", vertices: [demand.from, demand.to] });
      expect(actual.passage.axis).toBe(axis);
      expect(actual.metrics).toMatchObject({
        portalPlaneMm: 5000,
        clearWidthMm: demand.widthM * 1000,
        headroomMm: demand.headroomM * 1000,
      });
      expect(actual.witness).toBe(cold.read().reservation(portalIds.claim)?.witness);
      const floor = actual.metrics.floorMm / 1000,
        mid = floor + 0.91;
      // One physical sweep crosses the gate using the *cold* welded collider. Omitted subdivisions,
      // an invisible plug or a lost roof are not covered by reading an earlier semantic receipt.
      await withNativeContacts(
        {
          frame: actual.frame,
          covered: { min: [0, -2, 0], max: [12, 7, 12] },
          bodies: [{ owner: actual.owner, contact: actual.mesh.collision }],
          profile: { radius: 0.35, height: 1.8, maxDistance: 11, endpointError: 1e-5 },
        },
        (probe) => {
          const point = (along: number, y: number): Vec3 =>
            axis === "x" ? [along, y, demand.from[1]] : [demand.from[0], y, along];
          const from = point(2.5, mid),
            to = point(9.5, mid);
          for (const hit of [probe.sweep(from, to), probe.sweep(to, from)])
            expect(hit.kind).toBe("Clear");
          for (const x of [3, 4.99, 5.01, 8])
            expect(probe.ray(point(x, floor + 0.25), point(x, floor - 0.25))).toMatchObject({
              kind: "Hit",
              owner: actual.owner,
            });
          const interior = probe.ray(point(7, floor + 1), point(7, floor + demand.headroomM + 0.5));
          expect(interior.kind).toBe("Hit");
          if (interior.kind === "Hit")
            expect(interior.position[1]).toBeCloseTo(floor + demand.headroomM, 4);
        },
      );
      const retry = await terrainPortalGeneration(cold);
      expect(await retry.handle(renamed, signal)).toMatchObject({ kind: "GenerationFinalized" });
      expect(publishedPrefix(cold)).toEqual(prefix);
    },
  );
  it("keeps a protected or physically capped excavation from becoming an authoritative fact", async () => {
    const { journal } = await fresh(),
      before = publishedPrefix(journal),
      good = await terrainPortalGeneration(journal);
    // The same declared area has a real protected pillar at the other site; the caller has not
    // authorized moving it aside, and a different path must not replace the requested one.
    const blocked = { ...west, from: [2, 6] as const, to: [10, 6] as const, widthM: 2 };
    expect(
      await good.handle(terrainPortalDraft(journal.head(), blocked, "rock:protected"), signal),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    const source = new SubtractiveVolumeBuilder();
    const compromised = await terrainPortalGeneration(journal, {
      prepare: (q, options) => {
        const open = source.build(q, options),
          closed = source.build({ ...q, voids: [] }, options);
        if (open.kind !== "Built" || closed.kind !== "Built")
          throw Error("Damaged fixture failed to produce its two solids");
        return { kind: "Built", mesh: { ...open.mesh, collision: closed.mesh.collision } };
      },
    });
    expect(
      await compromised.handle(terrainPortalDraft(journal.head(), west), signal),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(publishedPrefix(journal)).toEqual(before);
  });
  it("requires exact independent F11 reconstruction even when alternative worker triangles describe the same volume", async () => {
    const { journal } = await fresh(),
      before = publishedPrefix(journal),
      source = new SubtractiveVolumeBuilder();
    const worker = await terrainPortalGeneration(journal, {
      prepare: (q, options) => {
        const result = source.build(q, options);
        if (result.kind !== "Built") return result;
        // The alternative quad diagonal has the same outward unit faces. The pack verifier accepts
        // this geometry, but the exact pinned writer output must not sign a worker's different bytes.
        const i = result.mesh.geometry.indices,
          [a, b, c, d] = [Number(i[0]), Number(i[1]), Number(i[2]), Number(i[5])];
        i.set([a, b, d, b, c, d], 0);
        return result;
      },
    });
    await expect(
      worker.handle(terrainPortalDraft(journal.head(), west), signal),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    expect(publishedPrefix(journal)).toEqual(before);
  });
  staticPublicationCases({
    catalog: async () => (await installedTerrainPortals()).catalog,
    draft: (h) => terrainPortalDraft(h, west),
    open: terrainPortalGeneration,
    seed: 41007,
    roles: 1,
  });
});
