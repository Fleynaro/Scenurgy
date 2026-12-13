import { expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalHash, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
import {
  foothillSitePack,
  regionalSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planSite } from "../../../apps/client/compute/site";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
  visitPad,
} from "@scenurgy/settlement-pack/frontier";
import { transport } from "../assets/site-transport";

// The application may know both intermediate services but must not require
// the director or either supplier to declare the shared nominal ancestor.
const common: SiteProviderPack = {
  namespace: "court",
  version: "1.0.0",
  symbols: [
    { id: "court:market", kind: "type", label: "Accessible market" },
    { id: "court:season", kind: "setting", label: "Closed season" },
    {
      id: "court:seasonal",
      kind: "type",
      label: "Hidden seasonal category",
      parents: ["court:market"],
      settings: ["court:season"],
    },
    { id: "court:arcade", kind: "type", label: "Arcaded selling", parents: ["court:seasonal"] },
    { id: "court:booth", kind: "type", label: "Open-air selling", parents: ["court:seasonal"] },
    { id: "court:water", kind: "type", label: "Water-only stall" },
  ],
  recipes: [],
};
type Entry = {
  readonly namespace: string;
  readonly owner: string;
  readonly detail: SiteGeometry["detail"];
};
/** @param larger - Give one independent implementation a physically deep eave.
 * @param trials - Collect real constructor calls in this exact Worker realm.
 * @returns A native test supplier with actual bearing and covered display,
 * not a fabricated score, a false verifier or a secret service predicate. */
function retailer(larger: boolean, trials: Entry[]): SiteProviderPack {
  const namespace = larger ? "arcade" : "pantry";
  const type = namespace + ":stall",
    provider = namespace + ":craft",
    service = larger ? "court:arcade" : "court:booth";
  return {
    namespace,
    version: "1.0.0",
    symbols: [
      {
        id: type,
        kind: "type",
        label: larger ? "Long-eaved arcade" : "Produce booth",
        parents: [service],
      },
      { id: provider, kind: "provider", label: "Build " + namespace, outputs: [type] },
    ],
    recipes: [
      {
        form: type,
        type,
        provider,
        version: "1.0.0",
        services: [service],
        width: 3,
        depth: 3,
        floors: 1,
        maxFloors: 1,
        water: false,
        entrance: false,
        useApproach: true,
        parcel: {
          widthM: 12,
          depthM: 12,
          ...(larger && { affinity: { period: 0.32, richness: 0.74 } }),
        },
        build(frame, item, width) {
          trials.push({ namespace, owner: item.id, detail: frame.mesh.detail });
          frame.face(
            namespace + ".foot",
            "stone",
            0xa8a082,
            [-2, 0, -2],
            [-2, 0, 2],
            [2, 0, 2],
            [2, 0, -2],
          );
          // At a 6.25 m pitch even the 1.25 m high clearance collar
          // cannot contain the wider eave. Both alternatives use the
          // same lawful parcel; the other provider physically fits.
          const h = larger ? width / 2 + 1.8 : 2.4;
          frame.face(
            namespace + ".awning",
            "wood",
            0x83553c,
            [-h, 2.7, -1.8],
            [-h, 2.7, 1.8],
            [h, 2.7, 1.8],
            [h, 2.7, -1.8],
          );
          frame.face(
            namespace + ".back",
            "wood",
            0x977159,
            [-2, 0, -1.8],
            [2, 0, -1.8],
            [2, 2.7, -1.8],
            [-2, 2.7, -1.8],
          );
        },
        verify(_item, geometry) {
          return (
            geometry.bounds.min[1] === 0 &&
            geometry.bounds.max[1] > 2.6 &&
            geometry.batches.some(({ parts }) =>
              parts.some(({ part }) => part === namespace + ".foot"),
            )
          );
        },
      },
    ],
  };
}
const layout: SiteSketch = {
  size: 37,
  cellSize: 6.25,
  relief: 1.2,
  vegetation: 0.2,
  rivers: 0,
  lakes: 0,
  style: { period: 0.68, richness: 0.56, hue: 241 },
  items: [],
  links: [],
  samples: [],
  courses: [
    {
      id: "spine",
      layer: "road",
      vertices: [
        [2, 29],
        [36, 29],
      ],
    },
  ],
  frontages: [
    {
      id: "shops",
      type: "court:market",
      min: [39, 24],
      end: [63, 36],
      count: [1, 1],
      floors: [1, 1],
      style: { period: 0.32, richness: 0.74, hue: 93 },
    },
    {
      id: "homes",
      type: "built:Dwelling",
      min: [64, 24],
      end: [93, 36],
      count: [1, 1],
      floors: [2, 2],
    },
  ],
};
/** @param attempts - Worker-local stock observations.
 * @returns Complete exact installation, including the ordinary urban builder. */
const build = (attempts: Entry[] = []) =>
  installSiteProviders([
    foothillSitePack,
    regionalSitePack,
    siteBuildings,
    common,
    retailer(true, attempts),
    retailer(false, attempts),
  ]);

/** @param type - Authored public requirement: abstract role or exact implementation child.
 * @returns The same mixed development, without relaxing any other constraint. */
function requirement(type: string): SiteSketch {
  return {
    ...layout,
    frontages: (layout.frontages ?? []).map((z) => (z.id === "shops" ? { ...z, type } : z)),
  };
}

const nonce = "7f39b400-712a-4dc8-aef2-a0213852ed84";
const context = allocatePlayerDraft(parseWorldSeed(614579), nonce);
const fields = (type: string) => new Map([["sketch", canonicalJson(requirement(type))]]);

/** @param type - One approved class or concrete child.
 * @param raw - Exercise the old text operand directly rather than hiding behind UI admission.
 * @returns Exact terminal and captured geometry work under independent Worker linkage. */
async function issue(type: string, raw = false) {
  const observed: Entry[] = [];
  const [kit, kernel] = await Promise.all([build(), build(observed)]);
  const composer = siteAuthoring(() => Promise.resolve(kit));
  const genesis = await composer.genesis(context);
  const command = raw
    ? canonicalJson(siteDraft(genesis, requirement(type)))
    : (await composer.author(context.seed, nonce, fields(type))).command;
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const telemetry = new Telemetry("test.signed-lineage", false);
  const span = telemetry.start("test.signed-lineage");
  const trace = telemetry.inject(span);
  const worker = transport(telemetry, kernel);
  try {
    const host = await siteGeneration(
      journal,
      (r, stop, prior) => planSite(worker.pool, r, telemetry, trace, stop, prior, genesis.catalog),
      { installation: kit },
    );
    const result = await host.handle(command, new AbortController().signal);
    expect(worker.detached()).toBe(true);
    return { result, genesis, journal, before, observed, sent: worker.sent.length };
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}

it("authors one mixed district from an eligible grandparent and uses the real independent measured alternative", async () => {
  const active = await build();
  const { streetTypes } = sketchVocabulary(active);
  expect(streetTypes?.["court:market"]).toBe("Accessible market");
  // The hidden intermediate still connects both nominal lineages, but
  // it is not itself an active request. Also omit unsupported categories,
  // the underlying surface root and a real water-only built-in.
  expect(active.metadata.isSubtype("pantry:stall", "court:market")).toBe(true);
  for (const disabled of ["court:seasonal", "court:water", "site:Moor", "site:Surface"])
    expect(streetTypes?.[disabled]).toBeUndefined();

  const { result, genesis, journal, observed, sent } = await issue("court:market");
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(sent).toBeGreaterThan(0);
  expect([...new Set(observed.map(({ namespace }) => namespace))]).toEqual(["arcade", "pantry"]);
  for (const row of ["arcade", "pantry"])
    expect(
      [
        ...new Set(
          observed.filter(({ namespace }) => namespace === row).map(({ detail }) => detail),
        ),
      ].sort(),
    ).toEqual(["far", "near"]);
  expect(observed.length).toBeLessThan(256);
  const checkpoint = journal.captureRootCheckpoint();
  expect(checkpoint.batches).toHaveLength(1);
  expect(checkpoint.receipts).toHaveLength(1);
  // Exact previous successful typed archive on 5dffcce with this same
  // declared context, provider lock and nominal request. Editor discovery
  // does not change the persisted arrangement, provider or command bytes.
  expect(await canonicalHash({ genesis, checkpoint })).toBe(
    "c4bc33092d73246d25787869d7c4d401542b5ca2682bc5ba7a7745af85ddb356",
  );
  const cold = WorldJournal.recover(genesis, structuredClone(checkpoint)),
    reader = await build();
  const { plan, request } = await restoreSite(cold, undefined, reader);
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  expect(plan.districts).toHaveLength(2);
  const plots = plan.districts;
  const market = plots?.find(({ zone }) => zone === "shops"),
    dwelling = plots?.find(({ zone }) => zone === "homes");
  if (!market || !dwelling) throw Error("Missing distinct committed premises");
  expect(market.item).toMatchObject({
    form: "pantry:stall",
    style: { period: 0.32, richness: 0.74, hue: 93 },
    floors: 1,
  });
  expect(dwelling.item).toMatchObject({
    form: "built:Dwelling",
    style: layout.style,
    floors: 2,
  });
  expect(market.port).toBe(dwelling.port);
  const field = planSiteFrontier(request, plan, reader.stock, reader);
  if (field.kind !== "Planned") throw Error(field.detail);
  for (const lot of [market, dwelling]) {
    expect(field.sample(...lot.front)).toMatchObject({ road: true, water: false, port: lot.port });
    expect(
      visitPad(lot.item, (x, z, foundation) => {
        const t = field.sample(x, z);
        return !t.water && !t.excluded && (!foundation || !t.road);
      }),
    ).toBe(true);
    const [x, z] = lot.item.at;
    const page: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
    for (const detail of ["near", "far"] as const) {
      const { geometry } = buildFrontierBlock(field, page, detail);
      if (!geometry) throw Error("Missing reconstructed stock");
      expect(verifyFrontierStock(field, page, geometry)).toBe(true);
      const part = lot === market ? "pantry.foot" : "base.stone";
      expect(
        geometry.batches.some(({ parts }) =>
          parts.some((p) => p.owner === lot.item.id && p.part === part && p.faceCount > 0),
        ),
      ).toBe(true);
    }
  }
  const inactive = {
    ...request,
    frontages: (request.frontages ?? []).map((z) =>
      z.id === market.zone ? { ...z, type: "court:seasonal" } : z,
    ),
  };
  expect(checkDistricts(inactive, plan, reader)).toBe(false);
  expect(planSiteFrontier(inactive, plan, reader.stock, reader).kind).toBe("Unresolved");
}, 18000);

it("refuses inactive raw scope without dispatch and never substitutes for an explicit child", async () => {
  const kit = await build(),
    composer = siteAuthoring(() => Promise.resolve(kit));
  await expect(composer.author(context.seed, nonce, fields("court:seasonal"))).rejects.toThrow(
    "Unknown sketch choice",
  );
  const inactive = await issue("court:seasonal", true);
  expect(inactive.result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(inactive.sent).toBe(0);
  expect(inactive.observed).toEqual([]);
  const fixed = await issue("arcade:stall");
  expect(fixed.result).toMatchObject({ kind: "Unresolved" });
  expect(fixed.sent).toBeGreaterThan(0);
  expect([...new Set(fixed.observed.map(({ namespace }) => namespace))]).toEqual(["arcade"]);
  for (const { journal, before } of [inactive, fixed]) {
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  }
}, 18000);
