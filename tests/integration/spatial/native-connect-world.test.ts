import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  nativeConnectGeneration,
  nativeConnectSite,
  restoreNativeConnection,
  reviewNativeConnection,
} from "../../../apps/client/composition/transport/native-connect";
import {
  nativeConnectDraft,
  nativeConnectorOwner,
  routeConnect,
} from "../../../apps/client/composition/transport/native-connect-contract";
import type { NativeConnectDemand } from "../../../apps/client/composition/transport/native-connect-geometry";

const id = (name: string) => parseDurableId("connect-test:" + name, "");
const signal = new AbortController().signal;
const profile: NativeConnectDemand = {
  stations: [
    [5, 7],
    [12, 7],
  ],
  widthMm: 2000,
  gradePermille: 120,
  headroomMm: 2750,
};
const site: SiteSketch = {
  size: 20,
  cellSize: 4.5,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { period: 0.7, richness: 0.5, hue: 213 },
  samples: [],
  links: [],
  items: [{ id: "planter", form: "street-fixtures:Planter", pin: [7, 11] }],
  courses: [
    {
      id: "first",
      layer: "road",
      vertices: [
        [2, 7],
        [5, 7],
      ],
    },
    {
      id: "second",
      layer: "road",
      vertices: [
        [12, 7],
        [17, 7],
      ],
    },
  ],
};

async function create(sketch: SiteSketch) {
  const kit = await nativeConnectSite(),
    host = await nativeConnectGeneration();
  const genesis = {
    world: id("bounded"),
    timeline: id("main"),
    seed: parseWorldSeed(71104),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const generated = await host.handle(journal, siteDraft(genesis, sketch), signal);
  expect(generated, canonicalJson(generated)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  return { host, genesis, journal };
}

it("commits one native Routes owner across real retained pavement through the ordinary dispatcher and cold recovery", async () => {
  expect((await nativeConnectSite()).metadata.lock).not.toBe((await bundledSite()).metadata.lock);
  const { host, genesis, journal } = await create(site);
  const original = journal.captureRootCheckpoint();
  const command = canonicalJson(nativeConnectDraft(journal.head(), id("build"), profile));
  const stale = canonicalJson(nativeConnectDraft(journal.head(), id("stale"), profile));
  const approval = await reviewNativeConnection(journal, command, signal);
  if (!approval) throw Error("No verified actual route review");
  expect(journal.captureRootCheckpoint()).toEqual(original);
  const result = await host.handle(journal, command, signal, approval);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const owner = nativeConnectorOwner(result.outcome.hash),
    saved = journal.captureRootCheckpoint();
  expect(result.outcome.bindings[routeConnect.role]).toEqual(owner);
  expect(saved.batches[0]).toEqual(original.batches[0]);
  expect(saved.batches[1]?.events.map((e) => e.kind)).toEqual(["Entity.Genesis", "Asset.Bind"]);
  expect(journal.read().asset(owner)?.recipe.provider).toBe(routeConnect.provider);
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const verified = await restoreNativeConnection(cold, owner, signal);
  if (!verified) throw Error("Native append cannot be cold reconstructed");
  expect(verified.asset).toEqual(journal.read().asset(owner));
  expect(verified.geometry.map((draw) => draw.id)).toEqual(["entrance", "road", "exit"]);
  expect(verified.geometry[1]?.indices.length).toBeGreaterThan(36);
  expect(verified.contacts).toHaveLength(3);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  expect(await host.handle(journal, command, signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  await expect(host.handle(journal, stale, signal)).rejects.toMatchObject({
    code: "StaleRevision",
  });
  expect(journal.captureRootCheckpoint()).toEqual(saved);
}, 25_000);

it("declines a physically identical-looking gap with an unlevel ground seam and publishes nothing", async () => {
  const { journal } = await create({
    ...site,
    relief: 2,
    samples: [
      ...[2, 3, 4, 5, 6, 11, 12, 13, 14, 15, 16, 17].flatMap((x) =>
        [6, 7, 8].map((z) => ({ at: [x, z] as const, layer: "height" as const, value: 0 })),
      ),
      ...[7, 8, 9, 10].flatMap((x) =>
        [6, 7, 8].map((z) => ({ at: [x, z] as const, layer: "height" as const, value: 0.5 })),
      ),
    ],
  });
  const before = journal.captureRootCheckpoint();
  const blocked = canonicalJson(nativeConnectDraft(journal.head(), id("blocked"), profile));
  expect(await reviewNativeConnection(journal, blocked, signal)).toBeUndefined();
  expect(journal.captureRootCheckpoint()).toEqual(before);
}, 25_000);

it("uses a rotated native section even when its internal stations aren't on the 125 mm end grid", async () => {
  const vertical: SiteSketch = {
    ...site,
    size: 19,
    cellSize: 6.25,
    style: { period: 0.28, richness: 0.41, hue: 95 },
    items: [{ id: "clock", form: "civic-fixtures:PublicClock", pin: [8, 9] }],
    courses: [
      {
        id: "short",
        layer: "road",
        vertices: [
          [10, 2],
          [10, 6],
        ],
      },
      {
        id: "other",
        layer: "road",
        vertices: [
          [10, 9],
          [10, 13],
        ],
      },
    ],
  };
  const demand: NativeConnectDemand = {
    stations: [
      [10, 9],
      [10, 6],
    ],
    widthMm: 2500,
    headroomMm: 3000,
    gradePermille: 140,
  };
  const { host, journal, genesis } = await create(vertical);
  const command = canonicalJson(nativeConnectDraft(journal.head(), id("northward"), demand));
  const accepted = await host.handle(journal, command, signal);
  if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const found = await restoreNativeConnection(
    cold,
    nativeConnectorOwner(accepted.outcome.hash),
    signal,
  );
  const native = found?.geometry.find((p) => p.id === "road");
  if (!native) throw Error("Missing retained native road mesh");
  expect(native.positions.some((v, i) => i % 3 === 2 && !Number.isInteger(v * 2000))).toBe(true);
}, 20000);

it("leaves the ordinary journal saveable when Stop wins the F11 barrier", async () => {
  const { journal } = await create(site);
  const original = journal.captureRootCheckpoint();
  const command = canonicalJson(nativeConnectDraft(journal.head(), id("stop"), profile));
  const approval = await reviewNativeConnection(journal, command, signal);
  if (!approval) throw Error("Missing approved route");
  const stop = new AbortController();
  let inspected = false;
  const host = await nativeConnectGeneration({
    trace(row) {
      if (row.phase === "verification" && row.outcome === "verified") {
        inspected = true;
        stop.abort();
      }
    },
  });
  await expect(host.handle(journal, command, stop.signal, approval)).rejects.toMatchObject({
    code: "Cancelled",
  });
  expect(inspected).toBe(true);
  const stopped = journal.captureRootCheckpoint();
  expect(stopped.batches).toEqual(original.batches);
  expect(stopped.head.revision).toBe(original.head.revision);
  expect(journal.receipt(id("stop"))?.kind).toBe("Cancelled");
}, 20000);
