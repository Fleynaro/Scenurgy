import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  observeStandardPavementEnds,
  readStandardPavementEndStreams,
} from "../../../apps/client/composition/transport/pavement-ends";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";

const session = "40ed0016-9ec8-49fd-9bdb-ede03b08c738";
const base: SiteSketch = {
  size: 20,
  cellSize: 4.5,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { period: 0.7, richness: 0.5, hue: 213 },
  samples: [],
  links: [],
  items: [{ id: "onlooker", form: "street-fixtures:Planter", pin: [7, 11] }],
};
const cases = [
  {
    sketch: {
      ...base,
      courses: [
        {
          id: "westLeg",
          layer: "road",
          vertices: [
            [2, 7],
            [5, 7],
          ],
        },
        {
          id: "eastLeg",
          layer: "road",
          vertices: [
            [13, 7],
            [17, 7],
          ],
        },
      ],
    } satisfies SiteSketch,
    stations: [
      [5, 7],
      [13, 7],
    ],
    axis: 0,
    widthMm: 2000,
    seed: 72004,
  },
  {
    sketch: {
      ...base,
      size: 19,
      cellSize: 6.25,
      style: { period: 0.31, richness: 0.67, hue: 67 },
      items: [{ id: "publicClock", form: "civic-fixtures:PublicClock", pin: [8, 10] }],
      courses: [
        {
          id: "lowerBank",
          layer: "road",
          vertices: [
            [10, 16],
            [10, 14],
          ],
        },
        {
          id: "upperBank",
          layer: "road",
          vertices: [
            [10, 5],
            [10, 2],
          ],
        },
      ],
    } satisfies SiteSketch,
    stations: [
      [10, 14],
      [10, 5],
    ],
    axis: 2,
    widthMm: 2500,
    seed: 42918,
  },
] as const;

async function authored(sketch: SiteSketch, seed: number, signal: AbortSignal) {
  const current = await bundledSite(),
    context = allocatePlayerDraft(parseWorldSeed(seed), session),
    { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context),
    draft = await capability.author(
      context.seed,
      session,
      new Map([["sketch", canonicalJson(sketch)]]),
    ),
    world = new WorldJournal(genesis),
    result = await (await installedWorldGeneration()).handle(world, draft.command, signal);
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  return { genesis, world };
}

it.each(cases)(
  "reads both true issued cuts on the ordinary Standard $axis axis and cold rechecks both",
  async ({ sketch, stations, axis, widthMm, seed }) => {
    const stop = new AbortController(),
      { signal } = stop,
      { world, genesis } = await authored(sketch, seed, signal),
      before = world.captureRootCheckpoint(),
      request = { stations, widthMm, headroomMm: 2750 },
      found = await observeStandardPavementEnds(world, request, signal);
    if (found.kind !== "Measured") throw Error(canonicalJson(found));
    expect(found.ends.map((end) => end.station)).toEqual(stations);
    expect(found.ends.map((end) => end.profile.axis)).toEqual([axis, axis]);
    expect(found.ends[0].profile.outward).toEqual(-found.ends[1].profile.outward);
    expect(found.ends[0].end).not.toBe(found.ends[1].end);
    expect(world.read().asset(found.origin.carrier)?.recipe.digest).toBe(found.origin.recipe);

    const streams = readStandardPavementEndStreams(world, found);
    if (!streams) throw Error("Missing independently admitted read");
    for (const [i, end] of found.ends.entries()) {
      const source = streams[i];
      if (!source) throw Error("Missing whole end");
      expect(source.pavement.geometry.indices.length).toBeGreaterThan(2);
      expect(source.pavement.collision.indices.length).toBeGreaterThan(2);
      expect(source.ground.geometry.indices.length).toBeGreaterThan(2);
      expect(source.ground.collision.indices.length).toBeGreaterThan(2);
      expect(measurePavementEnd(end.profile, source.pavement, source.ground, signal).kind).toBe(
        "Measured",
      );
    }
    const cold = WorldJournal.recover(genesis, structuredClone(before));
    expect(await observeStandardPavementEnds(cold, request, signal)).toEqual(found);
    expect(readStandardPavementEndStreams(cold, found)).toBeUndefined();
    expect(readStandardPavementEndStreams(world, structuredClone(found))).toBeUndefined();
    expect(world.captureRootCheckpoint()).toEqual(before);

    // Mutating a real native stream must fail without invalidating its exact,
    // privately retained source or replacing it with the intact visual stream.
    const bad = streams[0].pavement.collision.positions;
    for (let i = 1; i < bad.length; i += 3) bad[i] = Number(bad[i]) - 0.125;
    expect(
      measurePavementEnd(found.ends[0].profile, streams[0].pavement, streams[0].ground),
    ).toEqual({ kind: "Rejected", reason: "NoPavement", stream: "collision" });
    const fresh = readStandardPavementEndStreams(world, found);
    expect(fresh?.[0].pavement.collision.positions).not.toEqual(bad);
    stop.abort();
    expect(readStandardPavementEndStreams(world, found)).toBeUndefined();
  },
  20000,
);

it("does not issue partial records for a through hub, duplicate end, or missing local bearing", async () => {
  const signal = new AbortController().signal,
    scene = cases[0],
    request = { stations: scene.stations, widthMm: scene.widthMm, headroomMm: 2750 },
    { world } = await authored(scene.sketch, scene.seed, signal),
    before = world.captureRootCheckpoint();
  const query = (station: Cell) =>
    observeStandardPavementEnds(
      world,
      {
        ...request,
        stations: [scene.stations[0], station],
      },
      signal,
    );
  expect(await query([15, 7])).toEqual({ kind: "Rejected", reason: "Profile" });
  expect(await query(scene.stations[0])).toEqual({ kind: "Rejected", reason: "Profile" });
  expect(world.captureRootCheckpoint()).toEqual(before);

  // Keep both original approaches and their selected grid elevations. The
  // real slope touching the east collar is off the old paved hub but does
  // not supply the level apron this exact read needs.
  const blocked = await authored(
    {
      ...scene.sketch,
      relief: 2,
      samples: [
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17].flatMap((x) =>
          [6, 7, 8].map((z) => ({ at: [x, z] as Cell, layer: "height" as const, value: 0 })),
        ),
        ...[6, 7, 8].map((z) => ({ at: [12, z] as Cell, layer: "height" as const, value: 0.5 })),
      ],
    },
    scene.seed,
    signal,
  );
  const blockedBefore = blocked.world.captureRootCheckpoint();
  expect(await observeStandardPavementEnds(blocked.world, request, signal)).toEqual({
    kind: "Rejected",
    reason: "Blocked",
  });
  expect(blocked.world.captureRootCheckpoint()).toEqual(blockedBefore);
}, 20000);
