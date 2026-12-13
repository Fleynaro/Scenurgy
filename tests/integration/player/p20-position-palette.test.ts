import { expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed, type GenerationDraft } from "@scenurgy/contracts";
import type { GenerationDecision } from "@scenurgy/generation";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  solveSite,
  verifySite,
  type Cell,
  type SiteRequest,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  scopedPaletteSitePack,
  siteLayoutCapability,
  spatialPaletteSitePack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { installation } from "../../../apps/client/composition/installed-packs";
import { bundledSite, retainedSites } from "../../../apps/client/composition/site-installation";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";

const signal = new AbortController().signal;
const session = "647f8ca0-bca8-4fa6-9807-3b34350fdcd5";
const width = 19;
const zones = Object.values(
  import.meta.glob<SiteProviderPack | readonly SiteProviderPack[]>(
    "../../../asset-packs/*/site-stock.ts",
    { import: "default" },
  ),
);

/** @param edition - Exact locally activated search policy. @returns Real Standard stock and route host. */
async function link(edition: SiteProviderPack) {
  const standard = await bundledSite();
  if (standard.metadata.packPin(edition.namespace)?.version.startsWith(edition.version + "-"))
    return { kit: standard, bundled: true };
  const packs = (await Promise.all(zones.map((load) => load()))).flat();
  const programs = await installation.semantics("site:setting");
  const kit = await installSiteProviders(
    [...packs.filter((p) => p.namespace !== edition.namespace), edition],
    programs,
  );
  // After deployment, the comparison lock is already an exact retained reader.
  // Do not install a second dispatcher for the same catalog in this test.
  const registered = (await retainedSites()).find(
    (reader) => reader.metadata.lock === kit.metadata.lock,
  );
  return { kit: registered ?? kit, bundled: registered !== undefined };
}

/** @param at - The sole admissible native doorway parcel in this witness.
 * @param pin - Optional exact authored position, or free placement across both palettes.
 * @returns A narrow pigment stripe whose only viable centre has a wider physical foundation.
 * The stock is neither asked nor allowed to fit its whole width inside a style field. */
function scenario(at: Cell, pin?: Cell): SiteSketch {
  const [x, z] = at;
  const samples: SiteSketch["samples"][number][] = [];
  for (let a = 3; a <= 15; a++)
    for (let b = 3; b <= 15; b++) {
      const pad = Math.abs(a - x) <= 1 && Math.abs(b - z) <= 1;
      const landing = a === x + 2 && b === z;
      if (pad || landing) continue;
      samples.push({ at: [a, b], layer: "exclude", value: 1 });
    }
  return {
    size: width,
    cellSize: 4,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.31, richness: 0.57, hue: 55 },
    zones: [
      {
        id: "background",
        vertices: [
          [0, 0],
          [width, 0],
          [width, width],
          [0, width],
        ],
      },
      {
        id: "stripe",
        vertices: [
          [x, 3],
          [x + 1, 3],
          [x + 1, 16],
          [x, 16],
        ],
      },
      // Distinct declarations of the exact same region cannot use input order to break a tie.
      {
        id: "other-stripe",
        vertices: [
          [x, 3],
          [x + 1, 3],
          [x + 1, 16],
          [x, 16],
        ],
      },
    ],
    items: [
      {
        id: "subject",
        form: "built:Dwelling",
        facing: "east",
        ...(pin && { pin }),
        region: [3, 3, 15, 15],
      },
    ],
    samples,
    links: [],
  };
}

async function submit(args: {
  edition: SiteProviderPack;
  seed: number;
  centre: Cell;
  pin?: Cell;
  conflict?: boolean;
  localPeriod?: number;
  invert?: boolean;
}) {
  const { kit, bundled } = await link(args.edition);
  const capability = siteAuthoring(() => Promise.resolve(kit));
  const ctx = allocatePlayerDraft(parseWorldSeed(args.seed), session),
    genesis = await capability.genesis(ctx);
  const sketch = scenario(args.centre, args.pin);
  const base = await capability.author(
    ctx.seed,
    session,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const draft = JSON.parse(base.command) as GenerationDraft;
  const stripe = author.shape("zone.stripe"),
    subject = author.ref("subject");
  const obligations = [
    ...draft.constraints,
    author.require("background-era", "palette:periodIn", author.shape("zone.background"), 0.31),
    author.require("stripe-era", "palette:periodIn", stripe, 0.6),
    author.require("stripe-paint", "palette:hueIn", stripe, 204),
    // Zero is explicitly authored, not an absent override. It must also win after backtracking.
    author.require("owner-paint", "palette:hue", subject, 0),
    ...(args.conflict
      ? [author.require("other-era", "palette:periodIn", author.shape("zone.other-stripe"), 0.7)]
      : []),
    ...(args.localPeriod === undefined
      ? []
      : [author.require("owner-era", "palette:period", subject, args.localPeriod)]),
  ];
  const reviewed = await capability.review(
    ctx,
    canonicalJson({
      ...draft,
      constraints: args.invert ? obligations.reverse() : obligations,
    }),
  );
  const trace: GenerationDecision[] = [];
  const writer = await installedWorldGeneration(
    { trace: (event) => trace.push(event) },
    bundled ? [] : [siteLayoutCapability(kit)],
  );
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const result = await writer.handle(journal, reviewed.command, signal);
  return { kit, genesis, journal, before, result, trace, writer, reviewed };
}

it.each([
  [771039, [11, 8] as const, false],
  [2143685, [7, 12] as const, true],
])(
  "reopens a rejected native offer in a different scoped field, seed %i",
  async (seed, centre, invert) => {
    const { result, kit, journal, genesis, trace, writer, reviewed } = await submit({
      edition: spatialPaletteSitePack,
      seed,
      centre,
      invert,
    });
    expect(result, canonicalJson(trace.slice(-10))).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const trials = trace.filter((event) => event.phase === "providers");
    expect(trials).toHaveLength(2);
    const supplier = trials[0]?.offers?.find(({ role }) => role === "subject");
    expect(supplier).toMatchObject({ role: "subject", type: "built:Dwelling" });
    expect(trials[1]?.offers?.find(({ role }) => role === "subject")).toEqual(supplier);
    expect(
      trace.find((event) => event.phase === "specialist" && event.branch === 1)?.outcome,
    ).not.toBe("accepted");
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const done = await restoreSite(cold, undefined, (await link(spatialPaletteSitePack)).kit);
    expect(done.plan.placed).toHaveLength(1);
    const piece = done.plan.placed[0];
    if (!piece) throw Error("Missing observed native dwelling");
    expect(piece).toMatchObject({
      at: centre,
      form: "built:Dwelling",
      facing: 1,
      style: { period: 0.6, richness: 0.57, hue: 0 },
    });
    const mask = done.request.items[0]?.centreMask;
    const [x, z] = centre;
    expect(mask).toEqual(
      Array.from({ length: 13 }, (_, i) => [(i + 3) * width + x, (i + 3) * width + x]).flat(),
    );
    expect(done.request.items[0]?.pin).toBeUndefined();
    expect(piece.width).toBeGreaterThan(1);
    const native = buildSiteGeometry(done.plan, "near", z, z + 1, undefined, kit.stock);
    const rendered = native.owners.find((row) => row.id === piece.id)?.bounds;
    if (!rendered) throw Error("Missing independently built geometry");
    expect(rendered.max[0] - rendered.min[0]).toBeGreaterThan(4);
    expect(await writer.handle(cold, reviewed.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  },
  20_000,
);

it("keeps the original mixed-field refusal while contradictory pins cannot move or write", async () => {
  const seed = 578931,
    centre: Cell = [10, 9];
  const prior = await submit({ edition: scopedPaletteSitePack, seed, centre });
  expect(prior.result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  const pinned = await submit({
    edition: spatialPaletteSitePack,
    seed,
    centre,
    pin: centre,
    conflict: true,
  });
  expect(pinned.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  for (const denied of [prior, pinned]) {
    expect(denied.journal.snapshot().head).toBe(denied.before.head);
    expect(denied.journal.snapshot().view).toBe(denied.before.view);
    expect(denied.journal.batches(undefined, 1)).toHaveLength(0);
  }
  const explicit = await submit({
    edition: spatialPaletteSitePack,
    seed,
    centre,
    pin: centre,
    conflict: true,
    localPeriod: 0.35,
  });
  expect(explicit.result).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(explicit.journal, undefined, explicit.kit)).plan.placed[0],
  ).toMatchObject({ at: centre, pin: centre, style: { period: 0.35, hue: 0 } });
}, 20_000);

it("independently rejects a forged centre that would be physically legal at another palette", () => {
  const style = { period: 0.4, richness: 0.5, hue: 72 };
  const request: SiteRequest = {
    size: 9,
    cellSize: 4,
    seed: 41782,
    style,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [
      {
        id: "interchangeable",
        form: "lamp",
        style,
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
      },
    ],
  };
  const legal = solveSite(request);
  if (legal.kind !== "Witness") throw Error("The unrestricted fit must be legal");
  const p = legal.plan.placed[0];
  if (!p) throw Error("Missing opposite scope witness");
  const space = (p.at[0] + p.at[1] * request.size + 1) % (request.size * request.size);
  const centreMask = [space, space];
  const scoped = { ...request, items: request.items.map((item) => ({ ...item, centreMask })) };
  expect(verifySite(request, legal.plan)).toBe(true);
  expect(verifySite(scoped, { ...legal.plan, placed: [{ ...p, centreMask }] })).toBe(false);
  expect(solveSite(scoped)).toMatchObject({
    kind: "Witness",
    plan: { placed: [{ at: [space % request.size, Math.floor(space / request.size)] }] },
  });
});
