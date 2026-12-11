import { author, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import * as pack from "@scenurgy/settlement-pack";
import { surveyRiverHouseSite } from "../../../apps/world-host/compatibility/river-site/house/river-house-specialist";
import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it, vi } from "vitest";
import {
  installedRiverHouseSite,
  restoreRiverHouseSite,
  restoreRiverSite,
  riverHouseSiteDraft,
  riverHouseSiteGeneration,
} from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import { installedRiverSite, riverSiteOffers } from "../../../apps/world-host/compatibility/river-site/river-site-design";
import { riverSiteDraft, riverSiteGeneration } from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import {
  mutateFirstProposal,
  openPublicationFixture,
  publishedPrefix,
  staticPublicationCases,
} from "../generation/publication-fence-fixture";
import type { StaticEditionFixture } from "../generation/publication-fence-fixture";
import { checkIndexedDoor, checkNativeDoor, touchedTriangles } from "./river-house-contact-oracle";
import { measureSweep } from "./river-site-surface-oracle";

const signal = new AbortController().signal;
const edition = {
  catalog: async () => (await installedRiverHouseSite()).catalog,
  draft: riverHouseSiteDraft,
  open: riverHouseSiteGeneration,
  seed: 41017,
  roles: 5,
} satisfies StaticEditionFixture;

describe("five-role public generation, independent cold-door acceptance", () => {
  // Acceptance still goes through the shared gateway, exact-revision F11 candidate lease and
  // replay. Five coupled roles cannot weaken the competing-command or cancellation fences.
  staticPublicationCases(edition);

  it.each([
    { setbackM: 16, pair: "a" },
    { setbackM: 16.001, pair: "b" },
  ] as const)(
    "checks the static passage from its measured approach into the recovered $pair house",
    async ({ setbackM, pair }) => {
      const { genesis, journal, run } = await openPublicationFixture(edition);
      const draft = riverHouseSiteDraft(journal.head(), setbackM, 1.5);
      const accepted = await run.handle(draft, signal);
      if (accepted.kind !== "Committed") throw Error(`Missing verified house: ${accepted.kind}`);
      const { bindings } = accepted.outcome;
      expect(Object.keys(bindings).sort()).toEqual(["house", "land", "plot", "river", "road"]);
      const { house, land, plot, river, road } = bindings;
      if (!house || !land || !plot || !river || !road) throw Error("Missing accepted role");
      const saved = publishedPrefix(journal);
      const recovered = WorldJournal.recover(genesis, saved);
      const built = await restoreRiverHouseSite(recovered, signal);
      if (!built) throw Error("Accepted compound cannot materialize from durable history");
      const {
        tile,
        placement,
        house: { siting, shell },
      } = built;
      const { pose, connector } = siting;
      expect(built.revision).toBe(1);
      expect(placement.pair.key).toBe(pair);
      expect(placement.pair.plot).toBe(plot);
      expect(placement.pair.road).toBe(road);
      const batch = saved.batches[0];
      if (!batch) throw Error("Missing paired commit batch");
      expect(saved.receipts).toHaveLength(1);
      expect(batch.events).toHaveLength(11);
      expect(batch.events.filter((e) => e.kind === "Entity.Genesis")).toHaveLength(5);
      expect(batch.events.filter((e) => e.kind === "Relation.Add")).toHaveLength(5);
      expect(batch.events.filter((e) => e.kind === "Reservation.Claim")).toHaveLength(1);
      // Query the actual reduced relation graph; a pretty house drawn near a legitimate four-role
      // site does not prove the road and the selected dwelling are semantically connected.
      const service = await riverHouseSiteGeneration(recovered),
        head = recovered.head();
      for (const [from, relation, to] of [
        [house, "settlement:houseOn", plot],
        [road, "settlement:leadsToDoor", house],
        [river, "nature:channelOn", land],
        [plot, "settlement:clearOf", river],
        [road, "settlement:approaches", plot],
      ] as const) {
        const answer = await service.handle(
          {
            schemaVersion: 1,
            op: "World.Query",
            world: head.world,
            timeline: head.timeline,
            catalog: head.catalog,
            revision: head.revision,
            selector: { kind: "members", owner: from, relation, direction: "out" },
          },
          signal,
        );
        if (answer.kind !== "Query") throw Error("Expected the public relation query to succeed");
        expect(answer.entities.map((e) => e.id)).toEqual([to]);
      }
      const claim = recovered.read().reservation(riverSiteOffers.claim);
      if (!claim) throw Error("Missing compound scope reservation");
      expect(claim.owner).toBe(plot);
      expect(claim.witness).not.toBe(placement.witness); // a bare four-role lot cannot back a dwelling
      const terminal = placement.approach.stations.at(-1);
      if (!terminal) throw Error("No road terminal");
      const x = pose.westMm / 1000,
        y = pose.floorMm / 1000,
        z = pose.centerZmm / 1000;
      expect(pose.frame).toBe(tile.frame);
      expect(connector.from).toEqual(terminal);
      expect(connector.to).toEqual({ xMm: pose.westMm, yMm: terminal.yMm, zMm: terminal.zMm });
      expect(terminal.yMm / 1000).toBe(y);
      expect(terminal.zMm / 1000).toBe(z);
      // Clip the actual ground triangles under the entire 1.5 m strip, not just the intersection
      // between frontage AABBs or a ray at the road endpoint. Water must not even graze the walk.
      const bridge = { minX: terminal.xMm / 1000, maxX: x, minZ: z - 0.75, maxZ: z + 0.75 };
      expect(bridge.maxX - bridge.minX).toBe(1);
      expect(placement.approach.halfWidthMm).toBeGreaterThanOrEqual(750);
      expect(connector.halfWidthMm).toBe(750);
      // The connector is a separate emitted pair of triangles. Measuring only the underlying
      // bench would let a missing or sideways walkway appear to join house and frontage.
      const paved = measureSweep(
        {
          positions: Float32Array.from(connector.positionsMm, (v) => v / 1000),
          indices: Uint16Array.from(connector.indices),
        },
        bridge,
      );
      expect(paved.areaM2).toBeCloseTo(1.5, 9);
      expect(paved.lowM).toBe(y);
      expect(paved.highM).toBe(y);
      const support = measureSweep(tile.geometry, bridge);
      expect(support.areaM2).toBeCloseTo(1.5, 9);
      expect(support.lowM).toBe(y);
      expect(support.highM).toBe(y);
      expect(measureSweep(built.water, bridge).contacts).toBe(0);
      const probe = { frame: tile.frame, owner: house, westM: x, floorM: y, centreZM: z };
      checkIndexedDoor(shell.geometry, probe);
      checkIndexedDoor(shell.collision, probe);
      await checkNativeDoor(shell.collision, probe);
      // A footprint entirely in the plot still isn't enough: neither projecting eaves nor walls
      // may leave its reserved horizontal envelope in this finite pinned edition.
      for (const [which, lo, hi] of [
        [0, claim.bounds.min[0], claim.bounds.max[0]],
        [2, claim.bounds.min[1], claim.bounds.max[1]],
      ] as const) {
        const coordinates = Array.from(
          shell.geometry.indices,
          (i) => shell.geometry.positions[3 * i + which] ?? NaN,
        );
        expect(Math.min(...coordinates)).toBeGreaterThanOrEqual(lo);
        expect(Math.max(...coordinates)).toBeLessThanOrEqual(hi);
      }
      expect(await restoreRiverSite(recovered, signal)).toBeUndefined();
      expect(publishedPrefix(recovered)).toEqual(saved);
    },
  );

  it("accepts a semantic-only director request with no design pins or example role names", async () => {
    const { journal, run, draft } = await openPublicationFixture(edition);
    // This wire command declares only types and relations. A dispatcher tied to fixture keys
    // such as "house" or to an editor-selected asset could render the example but not bind this.
    const renamed: GenerationDraft = {
      ...draft,
      entities: [
        { id: "shoreline", type: "nature:Terrain", reuse: "new" },
        { id: "watercourse", type: "nature:River", reuse: "new" },
        { id: "allotment", type: "settlement:Plot", reuse: "new" },
        { id: "lane", type: "settlement:GroundApproach", reuse: "new" },
        { id: "residence", type: "settlement:House", reuse: "new" },
      ],
      constraints: [
        author.require(
          "riverOnLand",
          "nature:channelOn",
          author.ref("watercourse"),
          author.ref("shoreline"),
        ),
        author.require(
          "dryLot",
          "settlement:setbackAtLeast",
          author.ref("allotment"),
          author.ref("watercourse"),
          { value: 20, unit: "m" },
        ),
        author.require(
          "laneOnLot",
          "settlement:approaches",
          author.ref("lane"),
          author.ref("allotment"),
        ),
        author.require(
          "houseOnLot",
          "settlement:houseOn",
          author.ref("residence"),
          author.ref("allotment"),
        ),
        author.require(
          "laneToEntrance",
          "settlement:leadsToDoor",
          author.ref("lane"),
          author.ref("residence"),
        ),
        author.require("doorClearance", "settlement:doorWidthAtLeast", author.ref("residence"), {
          value: 1500,
          unit: "mm",
        }),
      ],
    };
    const got = await run.handle(renamed, signal);
    if (got.kind !== "Committed") throw Error("Semantic-only request failed to commit");
    expect(Object.keys(got.outcome.bindings).sort()).toEqual([
      "allotment",
      "lane",
      "residence",
      "shoreline",
      "watercourse",
    ]);
    expect(got.outcome.bindings.allotment).toBe(riverSiteOffers.pairs[1].plot);
    const owner = got.outcome.bindings.residence;
    if (!owner) throw Error("Missing caller's residence binding");
    expect(journal.read().entity(owner)?.status).toBe("live");
    expect((await restoreRiverHouseSite(journal, signal))?.placement.pair.key).toBe("b");
  });

  it("a broken house-specific trace exporter cannot acquire authority over a valid publication", async () => {
    const { journal, draft } = await openPublicationFixture(edition);
    const attempted: string[] = [];
    const observe = (name: string) => {
      if (name === "generation.river_house.survey") {
        attempted.push(name);
        throw Error("House survey tracer offline");
      }
      return {
        child: observe,
        finish: () => {
          if (name === "generation.river_house.verify") {
            attempted.push(name);
            throw Error("House verification exporter offline");
          }
        },
      };
    };
    const run = await riverHouseSiteGeneration(journal, { observe });
    // Nothing about the terrain, request, writer grant or solid geometry changed. Telemetry may
    // be missing, but neither a partial world nor a failed/cancelled generation is warranted.
    expect(await run.handle(draft, signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    expect(attempted).toEqual(["generation.river_house.survey", "generation.river_house.verify"]);
    expect(journal.commandReceipts(undefined, 2)).toHaveLength(1);
  });

  it("refuses a pessimistic worker width, even when the rest of its evidence is authentic", async () => {
    const { journal } = await openPublicationFixture(edition);
    const facts = await surveyRiverHouseSite(parseWorldSeed(edition.seed), signal);
    if (!facts || "kind" in facts) throw Error("Missing honest finite specialist report");
    // Every reported alternative now appears too narrow, but both genuine output meshes have
    // the same 1500 mm opening. A generator may NOT publish an impossibility from these claims.
    const narrowed = {
      ...facts,
      placements: facts.placements.map((p) => {
        if (!p.house) throw Error("Missing house row on an installed offer");
        return { ...p, house: { ...p.house, doorWidthM: 0.6 } };
      }),
    };
    const before = publishedPrefix(journal);
    const run = await riverHouseSiteGeneration(journal, {
      survey: () => Promise.resolve(narrowed),
    });
    expect(await run.handle(riverHouseSiteDraft(journal.head(), 16, 1.5), signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(publishedPrefix(journal)).toEqual(before);
  });

  it.each(["geometry", "collision"] as const)(
    "rejects a jamb that moves only in %s during verification",
    async (layer) => {
      const { journal, run } = await openPublicationFixture(edition),
        before = publishedPrefix(journal);
      const prepare = journal.prepare.bind(journal);
      let checked = 0;
      // Genuine seed, grant and accepted proposal through the planning stage. Only the final
      // reconstruction is tainted; the digest, part records, extrema and index counts remain.
      const gate = vi
        .spyOn(journal, "prepare")
        .mockImplementationOnce((attempt, proposal, verify) =>
          prepare(attempt, proposal, async (candidate) => {
            const original = pack.buildCottageShell;
            const hook = vi.spyOn(pack, "buildCottageShell").mockImplementation((...args) => {
              const shell = original(...args),
                [pose] = args;
              const source = shell[layer],
                positions = source.positions.slice();
              const x = pose.westMm / 1000,
                y = pose.floorMm / 1000,
                z = pose.centerZmm / 1000;
              let changed = 0;
              for (let i = 0; i < positions.length; i += 3) {
                const px = positions[i],
                  py = positions[i + 1],
                  pz = positions[i + 2];
                if (
                  px !== undefined &&
                  py !== undefined &&
                  pz === z + 0.75 &&
                  px >= x &&
                  px <= x + 0.25 &&
                  py >= y &&
                  py <= y + 2.25
                ) {
                  positions[i + 2] = z;
                  changed++;
                }
              }
              expect(changed).toBeGreaterThan(0);
              // A right jamb now cuts into a true positive witness, not just its hypothetical AABB.
              expect(
                touchedTriangles(
                  { ...source, positions },
                  [x - 0.1, y + 0.8, z + 0.2],
                  [x + 0.3, y + 1, z + 0.3],
                ),
              ).toBeGreaterThan(0);
              checked++;
              return layer === "geometry"
                ? { ...shell, geometry: { ...shell.geometry, positions } }
                : { ...shell, collision: { ...shell.collision, positions } };
            });
            try {
              return await verify(candidate);
            } finally {
              hook.mockRestore();
            }
          }),
        );
      const draft = riverHouseSiteDraft(journal.head(), 16, 1.5);
      try {
        await expect(run.handle(draft, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
        expect(checked).toBeGreaterThan(0);
        expect(publishedPrefix(journal)).toEqual(before);
      } finally {
        gate.mockRestore();
      }
      expect(await run.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    },
  );

  it("does not restore a fifth role from a legitimate older four-role catalog and claim", async () => {
    const legacy = {
      catalog: async () => (await installedRiverSite()).catalog,
      open: riverSiteGeneration,
      draft: riverSiteDraft,
      seed: 41017,
      roles: 4,
    };
    const { genesis, journal, run, draft } = await openPublicationFixture(legacy);
    expect(genesis.catalog).not.toBe(await edition.catalog());
    expect(await run.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    const saved = publishedPrefix(journal),
      recovered = WorldJournal.recover(genesis, saved);
    expect(await restoreRiverSite(recovered, signal)).toBeDefined();
    expect(await restoreRiverHouseSite(recovered, signal)).toBeUndefined();
    expect(publishedPrefix(recovered)).toEqual(saved);
  });

  it("will not publish when the genuinely solved house loses only its entrance relation", async () => {
    const { journal, run, draft } = await openPublicationFixture(edition),
      before = publishedPrefix(journal);
    const hook = mutateFirstProposal(journal, (p) => {
      const door = p.events.filter(
        (e) => e.kind === "Relation.Add" && e.edge.relation === "settlement:leadsToDoor",
      );
      expect(door).toHaveLength(1);
      return { ...p, events: p.events.filter((e) => e !== door[0]) };
    });
    try {
      await expect(run.handle(draft, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
      expect(hook.checked()).toBe(1); // This is a valid ledger delta, but not a verified five-role result.
      expect(publishedPrefix(journal)).toEqual(before);
    } finally {
      hook.restore();
    }
  });

  it("detects an unlabelled cap whose three vertices all lie outside a swept door", () => {
    // Every vertex and even the centre ray can miss this tiny upper-corner obstruction: full
    // triangle/box intersection must detect the solid independently of its name or stored range.
    const mesh = {
      positions: new Float32Array([0, -2, 2.5, 0, 3, 2.5, 0, 3, -1]),
      indices: new Uint16Array([0, 1, 2]),
    };
    expect(touchedTriangles(mesh, [-0.05, 0, -0.75], [0.1, 2.25, 0.75])).toBe(1);
    expect(touchedTriangles(mesh, [-0.05, 0.9, -0.0001], [0.1, 0.91, 0.0001])).toBe(0);
  });
});
