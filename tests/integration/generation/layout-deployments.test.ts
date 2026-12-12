import { expect, it, vi } from "vitest";
import { author, parseWorldSeed } from "@scenurgy/contracts";
import { floorPolicy } from "@scenurgy/interior-pack";
import {
  furnishingCapability,
  installedFurnishing,
  publishedFloorOwners,
} from "@scenurgy/interior-pack/specialists";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteDraft, siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  deploymentHost,
  installedWorldGeneration,
} from "../../../apps/client/composition/installed";
import {
  bundledSite,
  districtCaveCatalog,
  layeredCatalog,
  retainedSites,
  roadPageCatalog,
  routeCatalog,
  stockSite,
} from "../../../apps/client/composition/site-installation";
import { floorFixture } from "./floor-fixture";

const stop = new AbortController().signal;
const address = allocatePlayerDraft(parseWorldSeed(6581), "6b9d9fd6-ff0e-4f80-b08c-35153e286171");

it("links a measured furnishing deployment alongside every ordinary Site edition", async () => {
  const edition = await installedFurnishing();
  const { journal, operations, base } = await floorFixture(edition);
  const measure = vi.fn<typeof operations.measure>((...args) => operations.measure(...args));
  const link = furnishingCapability(edition, { ...operations, measure });
  const workshop = vi.fn(() =>
    Promise.resolve({
      id: "workshop",
      requires: ["interior"],
      layouts: () => Promise.resolve([link]),
    }),
  );
  const open = deploymentHost([workshop]);
  expect(workshop).not.toHaveBeenCalled();
  const registry = await open();
  expect(workshop).toHaveBeenCalledTimes(1);
  for (const kit of [await bundledSite(), ...(await retainedSites())]) {
    const genesis = playerGenesis(address, kit.metadata.lock);
    const survey = new WorldJournal(genesis);
    const command = siteDraft(genesis, {
      size: 12,
      cellSize: 3,
      style: { period: 0.4, richness: 0.6, hue: 80 },
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: [],
      links: [],
      items: [{ id: "residence", form: "shelter", floors: 2 }],
    });
    expect(await registry.handle(survey, command, stop)).toMatchObject({ kind: "Committed" });
    expect(survey.head()).toMatchObject({ catalog: kit.metadata.lock, revision: 1 });
  }
  expect(measure).not.toHaveBeenCalled();
  const draft = {
    ...base,
    entities: [{ id: "bench", type: floorPolicy.surface, reuse: "new" }],
    constraints: [author.require("sit", floorPolicy.seatedUse, author.ref("bench"))],
  };
  const answer = await registry.handle(journal, draft, stop);
  if (answer.kind !== "Committed") throw Error("Missing verified furnishing");
  expect(measure).toHaveBeenCalled();
  expect(
    publishedFloorOwners(journal, answer.outcome)
      .map(({ type }) => type)
      .sort(),
  ).toEqual([floorPolicy.member, floorPolicy.station].sort());
  expect(await registry.handle(journal, draft, stop)).toMatchObject({
    kind: "GenerationFinalized",
  });
  // Opening one embedded host must not install its worker for other recipients.
  expect(await (await installedWorldGeneration()).handle(journal, draft, stop)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
}, 15000);

it("rejects a broken host graph before invoking layouts and denies duplicate locks across sources", async () => {
  const layouts = vi.fn(() => Promise.resolve([]));
  const damaged = { id: "damaged", layouts };
  Reflect.deleteProperty(damaged, "layouts");
  await expect(deploymentHost([() => Promise.resolve(damaged)])()).rejects.toThrow(
    /Invalid layout deployment/u,
  );
  const missing = deploymentHost([
    () => Promise.resolve({ id: "orphan", requires: ["not-linked"], layouts }),
  ]);
  await expect(missing()).rejects.toThrow(/Missing generation dependency/u);
  const repeated = deploymentHost([() => Promise.resolve({ id: "settlement", layouts })]);
  await expect(repeated()).rejects.toThrow(/Ambiguous generation pack/u);
  expect(layouts).not.toHaveBeenCalled();
  const primary = siteLayoutCapability(await bundledSite());
  const competing = deploymentHost([
    () => Promise.resolve({ id: "competitor", layouts: () => Promise.resolve([primary]) }),
  ]);
  await expect(competing()).rejects.toThrow(/duplicate layout lock/u);
  const stock = siteLayoutCapability(await stockSite());
  await expect(installedWorldGeneration({}, [stock])).rejects.toThrow(/duplicate layout lock/u);
});

it("does not turn measured tools or worker-only editions into default writers", async () => {
  const registry = await installedWorldGeneration();
  for (const catalog of [routeCatalog, layeredCatalog, roadPageCatalog, districtCaveCatalog]) {
    const writer = new WorldJournal(playerGenesis(address, catalog));
    const before = writer.head();
    expect(await registry.handle(writer, {}, stop)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(writer.head()).toBe(before);
  }
});
