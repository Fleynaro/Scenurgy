import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  siteAssetPack,
  siteRangeBehavior,
  siteStockRegistry,
  solveSite,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import furniture from "@scenurgy/furniture-pack/site-stock";
import props from "@scenurgy/indoor-props-pack/site-stock";
import { sandglassOffer, staticDisplaySiteStock } from "@scenurgy/indoor-props-pack/site-display";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";

const signal = new AbortController().signal;
const style = { period: 0.56, richness: 0.39, hue: 164 };
const stock = [furniture, props, staticDisplaySiteStock];
const placement: SiteSketch = {
  size: 10,
  cellSize: 2.1,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style,
  samples: [],
  items: [
    { id: "display", form: "display-props:Sandglass", pin: [3, 4] },
    { id: "storage", form: "storage", pin: [6, 6] },
  ],
  links: [],
};

/** Use standard hard stock limits to isolate each viable real supplier in turn.
 * The abstract request and exact display type stay unchanged. */
const without = (pack: typeof furniture) =>
  pack.recipes
    .filter(({ services }) => services.includes("site:Storage"))
    .map(({ type }) => {
      const [namespace, name] = type.split(":");
      assert(namespace && name);
      return { form: `${namespace}:${name}` as const, max: 0 };
    });

async function open(seed: number) {
  const kit = await installSiteProviders(stock);
  const root = {
    world: parseDurableId("material:stock", ""),
    timeline: parseDurableId("material:local", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  return {
    kit,
    root,
    journal: new WorldJournal(root),
    host: await installedWorldGeneration({}, [siteLayoutCapability(kit)]),
  };
}

it.each([
  [34141, furniture, "props"],
  [71891, props, "furnish"],
] as const)(
  "projects real native sand from its qualified slot and cold-recovers interchangeable storage, seed %i",
  async (seed, rejected, chosen) => {
    const { kit, root, journal, host } = await open(seed);
    expect(
      (await bundledSite()).metadata.packPin(staticDisplaySiteStock.namespace),
    ).toBeUndefined();
    const command = siteDraft(root, {
      ...placement,
      limits: [{ form: "shelf", max: 0 }, ...without(rejected)],
    });
    const result = await host.handle(journal, canonicalJson(command), signal);
    assert(result.kind === "Committed", canonicalJson(result));
    expect(result.outcome.revision).toBe(1);
    const checkpoint = journal.captureRootCheckpoint(),
      cold = WorldJournal.recover(root, structuredClone(checkpoint)),
      checked = await installSiteProviders([...stock].reverse()),
      before = cold.snapshot();
    expect(checked.metadata.lock).toBe(kit.metadata.lock);
    const stored = cold.read().asset(parseDurableId("site:storage", ""));
    expect(stored?.recipe.provider.split(":")[0]).toBe(chosen);
    expect(stored?.recipe.packageDigest).toBe(checked.metadata.packPin(chosen)?.digest);
    expect(cold.read().asset(parseDurableId("site:display", ""))?.recipe).toMatchObject({
      provider: "display-props:build.Sandglass",
      outputType: "display-props:Sandglass",
      packageDigest: checked.metadata.packPin("display-props")?.digest,
    });
    for (const detail of ["near", "far"] as const) {
      const { plan, request, readback } = await restoreSite(cold, undefined, checked, undefined, {
        detail,
        maxBytes: 3 * 1024 * 1024,
        signal,
      });
      const showing = plan.placed.find(({ id }) => id === "display");
      expect(showing).toMatchObject({ at: [3, 4], form: "display-props:Sandglass", y: 0 });
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, checked.stock);
      const native = readback?.open(request, plan, checked.metadata.lock, detail, signal);
      assert(native);
      native.accept(0, mesh);
      expect(native.finish(mesh)).toBeGreaterThan(0);
      const parts = mesh.batches.flatMap((batch) =>
        batch.parts.filter(({ owner }) => owner === "display").map((run) => ({ batch, run })),
      );
      const sand = parts.filter(
          ({ run }) => run.part === "lower-sand" || run.part === "upper-sand",
        ),
        glass = parts.find(({ run }) => run.part === "bulbs"),
        foot = parts.find(({ run }) => run.part === "bottom");
      assert(sand.length === 2 && glass && foot);
      for (const { batch, run } of sand) {
        expect(batch.material).toBe("earth");
        expect(siteRangeBehavior(batch, run)).toMatchObject({ solid: false, opaque: true });
        expect(run.faceCount).toBeGreaterThan(8);
      }
      expect(glass.batch.material).toBe("glass");
      expect(siteRangeBehavior(glass.batch, glass.run)).toMatchObject({
        solid: true,
        opaque: false,
      });
      expect(siteRangeBehavior(foot.batch, foot.run)).toMatchObject({ solid: true, opaque: true });
      const ys = foot.batch.indices
        .slice(foot.run.firstFace * 3, (foot.run.firstFace + foot.run.faceCount) * 3)
        .map((index) => (Number(foot.batch.positions[index * 3 + 1]) === 0 ? 1 : 0));
      expect(ys.includes(1)).toBe(true);
    }
    expect(cold.snapshot()).toEqual(before);
  },
);

it("retains an exact storage type when incompatible instead of substituting its abstract sibling", async () => {
  const { root, journal, host } = await open(61051);
  const before = journal.snapshot();
  const command = siteDraft(root, {
    ...placement,
    items: placement.items.map((item) =>
      item.id === "storage" ? { ...item, form: "props:Pail" } : item,
    ),
    limits: [{ form: "props:Pail", max: 0 }],
  });
  const result = await host.handle(journal, canonicalJson(command), signal);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Unresolved" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);
});

it("does not derive finish, translucency or support from copied native material declarations", () => {
  const real = sandglassOffer.survey(style, 1, 93816, 1, 1, 1);
  const { substrateFamilies, slots, ...withoutProjection } = real;
  assert(substrateFamilies && slots);
  const proven = solveSite(
    {
      ...placement,
      seed: 93816,
      links: [],
      items: [
        {
          id: "display",
          form: "display-props:Sandglass",
          pin: [3, 4],
          width: 1,
          depth: 1,
          floors: 1,
          style,
          support: "land",
          entrance: false,
        },
      ],
    },
    { stock: siteStockRegistry(staticDisplaySiteStock.recipes) },
  );
  assert(proven.kind === "Witness");
  const emit = (data: typeof real) => {
    const pack = siteAssetPack("display-props", "refusal-control", {}, [
      { ...sandglassOffer, survey: () => data },
    ]);
    // Reproduce the same real plan and shape with altered fabrication data,
    // never a different catalog recipe claiming ownership of an existing World.
    return buildSiteGeometry(
      proven.plan,
      "near",
      0,
      proven.plan.size,
      undefined,
      siteStockRegistry(pack.recipes),
    );
  };
  expect(() => emit(real)).not.toThrow();
  // Same real native buffers with no supplying vocabulary are rejected by
  // the former central projector; no extra global sand alias has appeared.
  expect(() => emit({ ...withoutProjection, slots })).toThrow("Unsupported site substrate: sand");
  const missing = Object.fromEntries(
    Object.entries(substrateFamilies).filter(([id]) => id !== "homeware:sand"),
  );
  expect(() => emit({ ...real, substrateFamilies: missing })).toThrow(
    "Missing or incompatible native Site finish",
  );
  expect(() =>
    emit({ ...real, substrateFamilies: { ...substrateFamilies, "homeware:glass": "earth" } }),
  ).toThrow("Missing or incompatible native Site finish");
  expect(() =>
    emit({
      ...real,
      slots: () =>
        [...slots()].map((slot) =>
          slot.substance === "homeware:sand"
            ? { ...slot, substance: parseSymbol("homeware:wood", "") }
            : slot,
        ),
    }),
  ).toThrow("Unverified native slot");
});
