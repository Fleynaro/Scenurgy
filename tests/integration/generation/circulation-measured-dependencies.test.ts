import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import {
  circulationDraft,
  circulationGeneration,
  installCirculation,
  installedCirculation,
  prepareCirculationSupplier,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import {
  constructionParts,
  surveyConstruction,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import type { PartProvider } from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const read = new AbortController().signal;

async function fixture(building: string, rawSeed: number, x: number, z: number, length: number) {
  const stock = await installedCirculation(),
    shell = constructionParts.find((p) => p.id === "circulation:" + building),
    pavement = constructionParts.find((p) => p.id === "circulation:paving");
  if (!pavement || !shell) throw Error("Missing reference suppliers");
  const paving: PartProvider = pavement;
  // The structures and touring facilities are separate exact package pins.
  // Neither knows a concrete class or provider identity from the other.
  const measured: PartProvider = {
    ...shell,
    id: "structure:hall",
    type: "structure:Venue",
    version: "structure:" + building + "/1",
  };
  const readings: { method: string; heightMm: number }[] = [];
  function method(
    name: string,
    cost: number,
    width: number,
    accepts: (height: number) => boolean,
  ): PartProvider {
    return {
      ...paving,
      id: "tour:" + name,
      type: "tour:StagingWalk",
      version: "tour:" + name + "/1",
      reads: ["departure"],
      cost,
      size: { length, width },
      parameters: [],
      measure(at, size, survey, signal, observe, inputs) {
        const destination = inputs?.get("departure");
        if (destination?.frame !== survey.grid.frame) return;
        const height = destination.boundsMm.max[1] - destination.boundsMm.min[1];
        readings.push({ method: name, heightMm: height });
        return accepts(height) ? paving.measure(at, size, survey, signal, observe) : undefined;
      },
    };
  }
  // A compact visitor approach and a cheaper grand-venue approach can serve
  // the same passage interface. The grand option requires real headroom
  // over the destination's overall profile; a declared planar mouth is identical.
  const thresholdMm = 6000;
  const grand = method("grand", 0, 2250, (height) => height >= thresholdMm),
    compact = method("compact", 1, 1750, (height) => height < thresholdMm);
  const structures = await prepareCirculationSupplier("structure", "1.0.0", stock.pin, [measured]),
    tours = await prepareCirculationSupplier("tour", "1.0.0", stock.pin, [compact, grand]);
  const kit = await installCirculation(undefined, [structures, tours]);
  const head = {
    world: parseDurableId("trial:destination", ""),
    timeline: parseDurableId("trial:live", ""),
    seed: parseWorldSeed(rawSeed),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const survey = await surveyConstruction(head.seed, read),
    actual = survey && shell.measure({ x, z }, shell.size, survey, read);
  if (!actual?.mesh) throw Error("No measured target on held-out survey");
  return {
    head,
    actualMesh: actual.mesh,
    kit,
    stock,
    structures,
    tours,
    grand,
    compact,
    readings,
    draft: {
      ...circulationDraft(head),
      shapes: {
        datum: {
          kind: "point" as const,
          position: [x / 1000, actual.floor / 1000, z / 1000] as const,
        },
      },
    },
  };
}

async function gateway(
  kit: Awaited<ReturnType<typeof installCirculation>>,
  maxTrials = 2,
  options: Parameters<typeof installedWorldGeneration>[0] = {},
) {
  return installedWorldGeneration(options, [
    {
      catalog: kit.metadata.lock,
      open: (journal, tracing) => circulationGeneration(journal, { ...tracing, maxTrials }, kit),
    },
  ]);
}

it.each([
  {
    building: "gable",
    rawSeed: 33017,
    x: 40000,
    z: 24000,
    length: 7750,
    from: "apron",
    to: "gallery",
    winner: "compact",
    retained: false,
  },
  {
    building: "loft",
    rawSeed: 15071,
    x: 32000,
    z: 32000,
    length: 4000,
    from: "pathway",
    to: "readingRoom",
    winner: "grand",
    retained: true,
  },
])(
  "uses the independently measured destination to select $winner for $to",
  async ({ building, rawSeed, x, z, length, from, to, winner, retained }) => {
    const { head, draft, kit, stock, structures, tours, readings, actualMesh } = await fixture(
      building,
      rawSeed,
      x,
      z,
      length,
    );
    const journal = new WorldJournal(head),
      selected: string[] = [];
    let retireFirstProof = false;
    const host = await gateway(kit, 2, {
      trace(event) {
        if (event.phase === "providers")
          selected.push(
            ...(event.offers ?? []).filter((p) => p.role === from).map((p) => p.provider),
          );
        if (retireFirstProof && event.phase === "specialist" && event.outcome === "accepted") {
          retireFirstProof = false;
          journal.acquireWriter();
        }
      },
    });
    const locate = author.require(
      "location",
      "circulation:at",
      author.ref(to),
      author.shape("datum"),
    );
    let incumbent: string | undefined;
    if (retained) {
      const first = await host.handle(
        journal,
        {
          ...draft,
          commandId: "trial:structure",
          entities: [{ id: "existingStructure", type: "structure:Venue", reuse: "new" }],
          constraints: [
            author.require(
              "place",
              "circulation:at",
              author.ref("existingStructure"),
              author.shape("datum"),
            ),
          ],
        },
        read,
      );
      if (first.kind !== "Committed") throw Error(JSON.stringify(first));
      incumbent = first.outcome.bindings.existingStructure;
      if (!incumbent) throw Error("Missing retained structural owner");
    }
    const before = journal.read(),
      beforeRevision = journal.head().revision;
    const command = {
      ...draft,
      commandId: "trial:approach",
      entities: [
        { id: from, type: "tour:StagingWalk", reuse: "new" },
        {
          id: to,
          type: "structure:Venue",
          ...(incumbent ? { worldRef: incumbent, reuse: "existing-only" } : { reuse: "new" }),
        },
      ],
      constraints: [
        author.require("joint", "circulation:continues", author.ref(from), author.ref(to)),
        locate,
      ],
    };
    if (winner === "compact") {
      const limited = await gateway(kit, 1);
      expect(await limited.handle(journal, command, read)).toEqual({
        kind: "Unresolved",
        reason: "BudgetExceeded",
      });
      expect(readings.map((m) => m.method)).toEqual(["grand"]);
      expect(journal.read()).toBe(before);
      expect(journal.head().revision).toBe(beforeRevision);
      readings.length = 0;
    }

    // A locally proven alternative cannot publish after the old writer is
    // retired. The same admitted delivery must spend another trial and re-read.
    retireFirstProof = retained;
    const result = await host.handle(journal, command, read);
    if (result.kind !== "Committed") throw Error(JSON.stringify(result));
    expect(journal.head().revision).toBe(beforeRevision + 1);
    expect(journal.head().writerEpoch).toBe(retained ? 2 : 1);
    expect(selected).toEqual(
      winner === "compact" ? ["tour:grand", "tour:compact"] : ["tour:grand", "tour:grand"],
    );
    // Readiness follows actual mesh height and port correspondence, not the
    // catalogue declaration. Both temporary candidates receive this same measurement.
    let lowest = Infinity,
      highest = -Infinity;
    for (const stream of [actualMesh.geometry, actualMesh.collision])
      for (const vertex of stream.indices) {
        const y = stream.positions[vertex * 3 + 1];
        if (y === undefined) throw Error("Missing indexed height");
        lowest = Math.min(lowest, y);
        highest = Math.max(highest, y);
      }
    expect(readings.map((m) => m.heightMm)).toEqual(readings.map(() => (highest - lowest) * 1000));
    const route = result.outcome.bindings[from],
      venue = result.outcome.bindings[to];
    if (!route || !venue) throw Error("Missing joined identities");
    const committed = journal.read();
    expect(committed.asset(route)?.recipe).toMatchObject({
      provider: "tour:" + winner,
      packageDigest: tours.pin.digest,
    });
    expect(committed.asset(venue)?.recipe.packageDigest).toBe(structures.pin.digest);
    if (incumbent) {
      expect(venue).toBe(incumbent);
      expect(committed.asset(venue)).toEqual(before.asset(venue));
    }

    const recovered = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint())),
      fresh = await installCirculation(undefined, [tours, structures]);
    expect(fresh.metadata.lock).toBe(kit.metadata.lock);
    expect(await restoreCirculation(recovered, read, stock)).toBeUndefined();
    const proof = await restoreCirculation(recovered, read, fresh),
      restored = proof?.parts.find((p) => p.offer.owner === route);
    const live = (await restoreCirculation(journal, read, kit))?.parts.find(
      (p) => p.offer.owner === route,
    );
    if (!restored?.physical.mesh || !live?.physical.mesh) throw Error("Missing cold walk geometry");
    expect(restored.physical.run).toMatchObject({
      start: x - length,
      end: x,
      z,
      width: winner === "compact" ? 1750 : 2250,
    });
    expect(proof?.edges).toEqual([
      { kind: "circulation:continues", from, to: incumbent ? "existingStructure" : to },
    ]);
    expect(await sealMeshLayer(restored.physical.mesh)).toEqual(
      await sealMeshLayer(live.physical.mesh),
    );
    expect(recovered.read().asset(route)).toEqual(committed.asset(route));
    expect((await host.handle(recovered, command, read)).kind).toBe("GenerationFinalized");
  },
);

it("refuses an unbound prerequisite without invoking it or changing World, and seals linkage in the exact edition", async () => {
  const { head, draft, kit, tours, structures, grand, compact, readings } = await fixture(
    "gable",
    33017,
    40000,
    24000,
    7750,
  );
  const j = new WorldJournal(head),
    host = await gateway(kit),
    before = j.read();
  expect(
    await host.handle(
      j,
      {
        ...draft,
        entities: [
          { id: "walk", type: "tour:StagingWalk", reuse: "new" },
          { id: "unrelated", type: "structure:Venue", reuse: "new" },
        ],
        constraints: [],
      },
      read,
    ),
  ).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(readings).toEqual([]);
  expect(j.read()).toBe(before);
  expect(j.head().revision).toBe(0);
  await expect(
    installCirculation(undefined, [
      structures,
      { ...tours, links: [{ ...grand, reads: [] }, compact] },
    ]),
  ).rejects.toThrow("pinned declaration");
});
