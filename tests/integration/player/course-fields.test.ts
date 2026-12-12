import { expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  reachSitePack,
  traverseSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { promenadeSitePack } from "@scenurgy/settlement-pack/specialists/course";
import { WorldJournal } from "@scenurgy/world";
import { packs, session } from "../settlement/promenade-session";
import { planSite } from "../../../apps/client/compute/site";
import { site, siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  bundledSite,
  retainedSites,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";

const seed = parseWorldSeed(19323571);
const suffix = "629593e4-fdd6-459c-af06-7d304e4bfc8c";
const journey = { course: "stair", first: 3, last: 1 };
const walk = {
  from: "spring",
  to: "seat",
  kind: "connect" as const,
  distance: 1,
  via: "west",
  along: journey,
};
const sample: SiteSketch = {
  size: 17,
  cellSize: 1.87,
  style: { period: 0.4, richness: 0.51, hue: 128 },
  relief: 0.65,
  vegetation: 0.28,
  rivers: 0,
  lakes: 0,
  zones: [
    {
      id: "shelf",
      vertices: [
        [3, 2],
        [14, 2],
        [14, 9],
        [11, 9],
        [11, 8],
        [3, 8],
      ],
    },
    {
      id: "gap",
      vertices: [
        [7, 6],
        [10, 6],
        [10, 7],
        [7, 7],
      ],
    },
    {
      id: "turn",
      vertices: [
        [7, 11],
        [10, 11],
        [10, 12],
        [7, 12],
      ],
    },
  ],
  courses: [
    {
      id: "stair",
      layer: "road",
      vertices: [
        [3, 6],
        [5, 6],
        [7, 6],
        [11, 6],
        [13, 6],
      ],
    },
  ],
  samples: Array.from({ length: 17 }, (_, z) =>
    [7, 9].map((x) => ({ at: [x, z] as const, layer: "water" as const, value: 0 })),
  ).flat(),
  features: [{ id: "kelp", kind: "river" }],
  decks: [
    { id: "west", river: "kelp", zones: ["gap", "shelf"] },
    { id: "fan", river: "kelp", zones: ["turn"] },
  ],
  items: [
    { id: "spring", form: "waterSource", pin: [14, 6] },
    { id: "seat", form: "rest", pin: [2, 6] },
  ],
  links: [walk],
};
const fields = (form: unknown) => new Map([["sketch", JSON.stringify(form)]]);

it("authors a reverse journey on a two-mask deck and remeasures its occupied path with fresh workers on replay", async () => {
  const installation = await installSiteProviders(packs);
  let loads = 0;
  const editor = siteAuthoring(() =>
    ++loads === 1 ? Promise.resolve(installation) : bundledSite(),
  );
  const result = await editor.author(seed, suffix, fields(sample));
  const root = await editor.genesis(result);
  const prompt = await editor.parameters[0]?.prompt?.();
  if (!prompt) throw Error("Missing optional field");
  const encoded = prompt.encode({
    ...sample,
    links: [{ from: "spring", to: "seat", kind: "connect", via: "west", along: journey }],
  });
  expect(prompt.summary(encoded)).toMatchObject({
    "Required walk": "spring → seat on stair · vertices 3 → 1 via west",
    "Distinct bridges": "west over kelp in gap ∩ shelf; fan over kelp in turn",
  });
  const compact = await editor.author(seed, suffix, new Map([["sketch", encoded]]));
  expect(compact.command).toBe(result.command);
  // The independently authored operation names the public shape and actual
  // role pair, not a path index, list position, click owner or display label.
  const ordinary = siteDraft(root, {
    ...sample,
    links: [{ kind: "connect", distance: 1, via: "west", from: "spring", to: "seat" }],
  });
  const direct = canonicalJson({
    ...ordinary,
    constraints: [
      ...ordinary.constraints,
      author.require(
        "journey",
        "promenade:along",
        author.ref("spring"),
        author.ref("seat"),
        author.shape("course.stair"),
        3,
        1,
      ),
    ],
  });
  expect(result.command).toBe(direct);
  expect((await editor.review(result, direct)).hash).toBe(result.hash);
  const restored = await editor.editFields?.recover(result);
  if (!restored) throw Error("Lost manual course");
  const reopened = readSiteSketch(restored.get("sketch") ?? "", sketchVocabulary(installation));
  expect(reopened).toMatchObject({
    decks: sample.decks,
    links: sample.links,
    courses: sample.courses,
  });
  expect((await editor.author(seed, suffix, restored)).hash).toBe(result.hash);
  const extra = author.require(
    "explicitDistance",
    "site:near",
    author.ref("spring"),
    author.ref("seat"),
    14,
  );
  const mixed = await editor.review(
    result,
    canonicalJson({ ...ordinary, constraints: [...siteDraft(root, sample).constraints, extra] }),
  );
  const linked = await editor.editFields?.link?.(mixed);
  if (!linked) throw Error("Lost linked course");
  expect((await linked.author(seed, suffix, linked.fields)).hash).toBe(mixed.hash);
  expect(loads).toBe(1);
  const world = new WorldJournal(root);
  const signal = new AbortController().signal;
  await session(async (read, worker, log) => {
    const span = log.start("test.fields.journey");
    try {
      const host = await siteGeneration(
        world,
        (r, s, o) => planSite(worker.pool, r, log, log.inject(span), s, o, root.catalog),
        { installation, course: read },
      );
      const answer = await host.handle(result.command, signal);
      if (answer.kind !== "Committed") throw Error(canonicalJson(answer));
    } finally {
      log.finish(span, "ok");
    }
  });
  const cold = WorldJournal.recover(root, structuredClone(world.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, installation)).rejects.toThrow();
  await session(async (read) => {
    const { request } = await restoreSite(cold, undefined, installation, { read, signal });
    const events = cold.batchAtRevision(1)?.events ?? [];
    const sources = events.flatMap((e) =>
      e.kind === "Asset.Bind" && "siteSource" in e.binding.recipe.construction
        ? [e.binding.recipe.construction.siteSource]
        : [],
    );
    expect(sources).toEqual([expect.objectContaining({ ir: result.ir, priorRevision: 0 })]);
    expect(request.links).toContainEqual({
      kind: "connect",
      from: "spring",
      to: "seat",
      via: "west",
      distance: 1,
    });
  });
}, 20000);

it("never adds bridge masks or ordered travel to stock, retained or current grants", async () => {
  const proposed = await installSiteProviders(packs);
  await expect(siteForLock(proposed.metadata.lock)).rejects.toThrow(/Unlinked/u);
  await expect(site.author(seed, suffix, fields(sample))).rejects.toThrow();
  const { decks, ...bare } = sample;
  expect(decks).toHaveLength(2);
  const dry = {
    ...bare,
    links: [{ from: "seat", to: "spring", kind: "connect", along: journey, distance: 1 }],
  };
  const deckOnly = { ...sample, links: [] };
  const original = await siteForLock(undefined),
    active = await bundledSite();
  const old = [original, ...(await retainedSites()), active];
  for (const kit of old) {
    const vocabulary = sketchVocabulary(kit);
    const fieldsForEdition = siteAuthoring(() => Promise.resolve(kit));
    const prompt = await fieldsForEdition.parameters[0]?.prompt?.();
    expect(prompt?.guide).not.toMatch(/along:|decks\[\]/u);
    for (const denied of [dry, deckOnly]) {
      expect(() => readSiteSketch(JSON.stringify(denied), vocabulary)).toThrow();
      expect(() => prompt?.encode(denied)).toThrow();
    }
    const plain = await fieldsForEdition.author(seed, suffix, fields({ ...bare, links: [] }));
    expect(await fieldsForEdition.editFields?.recover(plain)).toBeDefined();
  }
  const paths = await installSiteProviders([promenadeSitePack]);
  const masks = await installSiteProviders([reachSitePack]);
  for (const [kit, yes, no, op] of [
    [paths, dry, deckOnly, "promenade:along"],
    [masks, deckOnly, dry, "reach:cross"],
  ] as const) {
    const editor = siteAuthoring(() => Promise.resolve(kit));
    const good = await editor.author(seed, suffix, fields(yes));
    expect(good.command).toContain(op);
    expect(await editor.editFields?.recover(good)).toBeDefined();
    await expect(editor.author(seed, suffix, fields(no))).rejects.toThrow();
  }
}, 20000);

it("rejects dangling or ambiguous trip references before invoking the planner", async () => {
  const kit = await installSiteProviders([...packs, traverseSitePack]);
  const prompt = await siteAuthoring(() => Promise.resolve(kit)).parameters[0]?.prompt?.();
  const values = sketchVocabulary(kit);
  if (!prompt) throw Error("Missing prompt");
  const journeys = [
    { course: "missing" },
    { first: 1 },
    { first: -1 },
    { last: 1.5 },
    { last: 5 },
    { first: "3" },
    { to: "seat" },
  ].map((change) => ({ links: [{ ...walk, along: { ...journey, ...change } }] }));
  const bridge = { id: "west", river: "kelp", zones: ["gap"] };
  const links = [
    { ...walk, kind: "near" },
    { ...walk, kind: "servedBy" },
    { ...walk, from: "missing" },
    { ...walk, to: "spring" },
    { ...walk, via: "brass" },
    { ...walk, along: null },
  ].map((bad) => ({ links: [bad] }));
  const invalid = [
    ...journeys,
    ...links,
    { links: [walk, walk] },
    { links: [walk, { ...walk, from: "seat", to: "spring" }] },
    { links: [walk, { from: "spring", to: "seat", kind: "connect", distance: 1 }] },
    { size: 33 },
    { decks: [bridge, bridge] },
    { decks: [{ ...bridge, id: "kelp" }] },
    { decks: [{ ...bridge, river: "fan" }] },
    { decks: [{ ...bridge, zones: [] }] },
    { decks: [{ ...bridge, zones: ["gap", "gap"] }] },
    { decks: [{ ...bridge, zones: ["bank"] }] },
    { decks: [{ ...bridge, allowedCells: [0, 1, 2] }] },
    {
      features: [{ id: "kelp", kind: "river", zones: ["gap"], crossing: true }],
      links: [{ ...walk, via: "kelp" }],
    },
    { courses: sample.courses?.map((c) => ({ ...c, layer: "water" })) },
    { items: sample.items.map((i) => ({ ...i, amount: [1, 1] })) },
  ];
  for (const bad of invalid) {
    const form = { ...sample, ...bad };
    expect(() => readSiteSketch(JSON.stringify(form), values)).toThrow();
    expect(() => prompt.encode(form)).toThrow();
  }
  expect(
    sketchVocabulary(await installSiteProviders([districtSitePack, traverseSitePack])).decks,
  ).toBeUndefined();
});
