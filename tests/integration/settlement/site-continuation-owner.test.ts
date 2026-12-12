import { expect, it } from "vitest";
import { hashAssetRecipe, sealAssetRecipe } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  installedSite,
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import type { AssetBinding } from "@scenurgy/world";

const id = (key: string) => parseDurableId(key, "");
const signal = new AbortController().signal;

/** Commit a surface, then offer two bodies so the second binding legitimately has no joined witness. */
async function survey() {
  const root = {
    world: id("carriers:world"),
    timeline: id("carriers:timeline"),
    seed: parseWorldSeed(19),
    catalog: (await installedSite()).metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal);
  const sketch: SiteSketch = {
    size: 12,
    cellSize: 2,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.65, richness: 0.53, hue: 137 },
    samples: [],
    links: [],
    items: [],
  };
  const initial = await host.handle(canonicalJson(siteDraft(root, sketch)), signal);
  if (initial.kind !== "Committed") throw Error(canonicalJson(initial));
  const ground = journal.read().byType("site:Surface", undefined, 1)[0]?.id;
  if (!ground) throw Error("Missing established surface");
  const addition = canonicalJson({
    ...siteDraft(root, {
      ...sketch,
      items: [
        { id: "lamp", form: "lamp", pin: [3, 4] },
        { id: "rock", form: "rock", pin: [7, 8] },
      ],
    }),
    commandId: "carriers:extend",
  });
  return { root, journal, host, ground, addition };
}

/** Publish a disjoint sensor with its own namesake metadata through a scoped World grant. */
async function placeSensor(journal: WorldJournal, owner: DurableId, ground?: DurableId) {
  const { world, timeline, catalog } = journal.head();
  const provider = parseSymbol("sensor:prepare", "");
  const packageDigest = "7".repeat(64);
  const bindings: Record<string, DurableId> = { sensor: owner, ...(ground && { terrain: ground }) };
  const commandId = id("sensor:install");
  const hash = await canonicalHash({ commandId, bindings });
  const recipe = await sealAssetRecipe({
    provider,
    catalog,
    packageDigest,
    dependencyFingerprint: hash,
    recipeVersion: 1,
    construction: {
      schemaVersion: 1,
      bounds: { min: [0, 0, 0], max: [1, 1, 1] },
      accuracy: "conservative",
      parts: [],
      slots: [],
      attachments: [],
      supports: [],
      colliders: [],
      body: { kind: "static" },
      fracture: { kind: "none", reason: parseSymbol("sensor:fixed", "") },
      lods: [{ level: 0, deviation: 0, maxTriangles: 0, maxBytes: 0, exactParts: [], ports: [] }],
      form: "tripod",
      style: { period: 0.5, richness: 0.4, hue: 80 },
      floors: 1,
      cellSize: 2,
      siteAddition: { calibrationStation: "east" },
    },
  });
  const binding: AssetBinding = {
    schemaVersion: 1,
    owner,
    frame: siteFrame,
    recipe,
    pose: { position: [90, 0, 0], rotation: [0, 0, 0, 1] },
  };
  const start = journal.begin(
    { world, timeline, catalog, commandId, hash },
    {
      world,
      timeline,
      continuity: siteContext.continuity,
      roles: Object.keys(bindings),
      genesisTypes: ["sensor:Station"],
      subjectGenesis: [],
      destroyIds: [],
      assetBindings: [{ owner, provider, packageDigest, frame: siteFrame }],
    },
  );
  if (start.kind !== "Attempt") throw Error("Missing sensor grant");
  journal.commit(
    await journal.prepare(
      start.attempt,
      {
        events: [
          { kind: "Entity.Genesis", entity: { id: owner, types: ["sensor:Station"] } },
          { kind: "Asset.Bind", binding },
        ],
        bindings,
      },
      ({ after }) => canonicalJson(after.asset(owner)) === canonicalJson(binding),
    ),
  );
  return binding;
}

it.each([
  { key: "sensor:seismograph", bindSurface: true },
  { key: "site:instrument", bindSurface: false },
  { key: "site:external.gauge", bindSurface: true },
])(
  "isolates private sensor metadata from site continuation records for $key",
  async ({ key, bindSurface }) => {
    const { root, journal, ground, addition } = await survey();
    const original = await restoreSite(journal);
    const binding = await placeSensor(journal, id(key), bindSurface ? ground : undefined);
    const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
    expect(await restoreSite(cold)).toEqual(original);
    expect((await (await siteGeneration(cold)).handle(addition, signal)).kind).toBe("Committed");
    const reopened = WorldJournal.recover(root, cold.captureRootCheckpoint());
    expect((await restoreSite(reopened)).plan.placed.map((body) => body.id).sort()).toEqual([
      "lamp",
      "rock",
    ]);
    expect(reopened.read().asset(binding.owner)).toEqual(binding);
  },
);

it.each(["missing witness", "invalid witness", "missing stock field"])(
  "rejects damage to the first genuine new body (%s)",
  async (damage) => {
    const { root, journal, host, addition } = await survey();
    expect((await host.handle(addition, signal)).kind).toBe("Committed");
    const saved = journal.captureRootCheckpoint();
    const last = saved.batches.at(-1);
    if (!last) throw Error("Missing site batch");
    const events = await Promise.all(
      last.events.map(async (event) => {
        if (event.kind !== "Asset.Bind" || !("siteAddition" in event.binding.recipe.construction))
          return event;
        const { digest: previous, ...recipe } = event.binding.recipe;
        const construction: Record<string, unknown> = { ...recipe.construction };
        if (damage === "missing witness") delete construction.siteAddition;
        else if (damage === "missing stock field") delete construction.form;
        else construction.siteAddition = { revision: last.revision, blocked: "invalid" };
        const data = { ...recipe, construction };
        const digest = await hashAssetRecipe(data);
        expect(digest).not.toBe(previous);
        return { ...event, binding: { ...event.binding, recipe: { ...data, digest } } };
      }),
    );
    const cold = WorldJournal.recover(root, {
      ...saved,
      batches: [...saved.batches.slice(0, -1), { ...last, events }],
    });
    await expect(restoreSite(cold)).rejects.toThrow("Invalid site continuation");
  },
);

it("rejects a genuine stock witness when its receipt loses the surface alias", async () => {
  const { root, journal, host, ground, addition } = await survey();
  expect((await host.handle(addition, signal)).kind).toBe("Committed");
  const saved = journal.captureRootCheckpoint();
  const last = saved.batches.at(-1);
  if (!last) throw Error("Missing site batch");
  const bindings = Object.fromEntries(
    Object.entries(last.outcome.bindings).map(([role, body]) => [
      role,
      body === ground ? id("site:rock") : body,
    ]),
  );
  const outcome = { ...last.outcome, bindings };
  const cold = WorldJournal.recover(root, {
    ...saved,
    batches: [...saved.batches.slice(0, -1), { ...last, outcome }],
    receipts: saved.receipts.map((r) =>
      r.kind === "Committed" && r.outcome.commandId === outcome.commandId ? { ...r, outcome } : r,
    ),
  });
  await expect(restoreSite(cold)).rejects.toThrow("Invalid site continuation");
});
