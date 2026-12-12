import {
  author,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  circulationAuthority,
  circulationDraft,
  installedCirculation,
  installedTerraceCirculation,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;

async function setup(seed: number) {
  const edition = await installedTerraceCirculation();
  const head = {
    world: parseDurableId("survey:district", ""),
    timeline: parseDurableId("survey:initial", ""),
    seed: parseWorldSeed(seed),
    catalog: edition.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  // No extra links from a test. Both recipients must be found by the real manifest.
  const registry = await installedWorldGeneration();
  return { head, edition, registry, draft: circulationDraft(head) };
}

it.each([
  { seed: 19293, design: undefined, offset: 1750, width: 2.5, length: 6 },
  { seed: 817, design: "ridgeworks:offset.design", offset: -4500, width: 1.5, length: 4.5 },
])(
  "discovers the deployed suppliers, including displaced exit $offset, without test linkage",
  async ({ seed, design, offset, width, length }) => {
    const { head, edition, registry, draft } = await setup(seed);
    const owner = author.ref("office"),
      end = author.ref("records");
    const command = canonicalJson({
      ...draft,
      entities: [
        { id: "records", type: "terraces:CoveredRun" },
        { id: "office", type: "circulation:Shelter", ...(design && { design }) },
      ],
      constraints: [
        author.require("entry", "circulation:approachable", owner),
        author.require("connected", "circulation:continues", owner, end),
        author.require("ascent", "circulation:upperAccess", owner),
        author.require("length", "circulation:length", end, { value: length, unit: "m" }),
        author.require("width", "circulation:width", end, { value: width, unit: "m" }),
      ],
    });
    const gate = new GenerationGateway(edition.metadata, circulationAuthority(head, edition));
    const admitted = await gate.admit(command);
    if (admitted.kind !== "Admitted") throw Error("Request not independently admitted");
    const journal = new WorldJournal(head);
    const delivered = await registry.handle(journal, command, signal);
    expect(delivered).toMatchObject({
      kind: "Committed",
      outcome: { hash: admitted.hash, revision: 1 },
    });
    const copy = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
    const restored = await restoreCirculation(copy, signal, await installedTerraceCirculation());
    expect(restored?.parts).toHaveLength(4);
    const route = restored?.transfers?.[0];
    if (!route) throw Error("No measured route");
    expect(route.departureMm[2] - route.thresholdMm[2]).toBe(offset);
    expect(route.departureMm[1] - route.thresholdMm[1]).toBe(3000);
    const run = restored.parts.find((p) => p.offer.role === "records")?.physical.run;
    expect(run?.width).toBe(width * 1000);
    expect(run && run.end - run.start).toBe(length * 1000);
    expect(await restoreCirculation(copy, signal)).toBeUndefined();
  },
);

it("retains the stock recipient and keeps ordinary street-level rock distinct from an upper walk", async () => {
  const { head, edition, registry, draft } = await setup(117);
  const stock = await installedCirculation();
  expect(stock.metadata.lock).toBe(
    "62d8195a006a17dfb03d8cbd120bee0fd25fa41d54ea59a7ada33ae4aafb9def",
  );
  expect(edition.metadata.lock).toBe(
    "22a3a5ca51433af9eda1d0204143f31675a9e36169e35cd712762e650c3a768e",
  );
  expect(edition.metadata.packPin(stock.pin.namespace)).toEqual(stock.pin);
  expect(stock.metadata.packPin("terraces")).toBeUndefined();
  expect(() => circulationAuthority(head, stock)).toThrow(/edition/u);
  const basic = { ...head, catalog: stock.metadata.lock };
  const journal = new WorldJournal(basic);
  const command = canonicalJson({
    ...draft,
    entities: [
      { id: "way", type: "circulation:Pavement" },
      { id: "bunker", type: "terraces:LevelRun" },
    ],
    constraints: [
      author.require("link", "circulation:continues", author.ref("way"), author.ref("bunker")),
    ],
  });
  const gate = new GenerationGateway(stock.metadata, circulationAuthority(basic, stock));
  await expect(gate.admit(command)).rejects.toMatchObject({ path: "/catalog" });
  const first = await registry.handle(
    journal,
    {
      ...circulationDraft(basic),
      constraints: [author.require("cover", "circulation:provideShelter")],
    },
    signal,
  );
  expect(first.kind).toBe("Committed");
  expect(await restoreCirculation(journal, signal, edition)).toBeUndefined();
  expect((await restoreCirculation(journal, signal))?.parts).toHaveLength(1);
  const local = new WorldJournal(head);
  expect((await registry.handle(local, command, signal)).kind).toBe("Committed");
  const ground = await restoreCirculation(local, signal, edition);
  expect(ground?.parts).toHaveLength(2);
  expect(ground?.transfers).toBeUndefined();
  expect(new Set(ground?.parts.map((p) => p.physical.floor)).size).toBe(1);
});
