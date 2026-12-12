import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { observeRiverSpans, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  traverseSitePack,
  installSiteProviders,
  restoreSite,
  siteAuthority,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { linkedScopes } from "../../../apps/client/player/site-editor/linked-scopes";
import {
  createSitePromptField,
  sitePromptField,
} from "../../../apps/client/player/site-editor/prompt";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import {
  changeDrawing,
  createMapReview,
} from "../../../apps/client/player/site-editor/vector-review";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";

// Held out from the solver tests. Two complete inputs are deliberately not produced
// by serializing one to build the other. The compact prompt elides palette, link
// defaults and two mark positions; neither spelling selects a constructor or a bank.
const manual: SiteSketch = {
  size: 23,
  cellSize: 3.5,
  relief: 0.5,
  vegetation: 0.26,
  rivers: 0,
  lakes: 0,
  style: { period: 0.2, richness: 0.58, hue: 168 },
  zones: [
    {
      id: "fjord",
      vertices: [
        [2, 1],
        [21, 1],
        [21, 22],
        [4, 22],
        [4, 13],
        [2, 13],
      ],
    },
    {
      id: "lane",
      vertices: [
        [5, 6],
        [17, 6],
        [17, 17],
        [5, 17],
      ],
    },
  ],
  features: [
    { id: "ember", kind: "river", zones: ["fjord", "lane"], crossing: true },
    { id: "west", kind: "clearing", area: 11, zones: ["fjord"] },
  ],
  items: [
    { id: "guest", form: "rest", zones: ["fjord"] },
    { id: "beacon", form: "light", zones: ["fjord"] },
  ],
  links: [{ from: "guest", to: "beacon", kind: "connect", distance: 1 }],
  samples: [
    { at: [0, 9], layer: "rock", value: 0.7 },
    { at: [0, 10], layer: "rock", value: 0.7 },
    { at: [0, 11], layer: "rock", value: 0.7 },
  ],
};
const proposed = {
  size: 23,
  cellSize: 3.5,
  relief: 0.5,
  vegetation: 0.26,
  style: { hue: 168 },
  zones: [
    {
      id: "fjord",
      vertices: [
        [2, 1],
        [21, 1],
        [21, 22],
        [4, 22],
        [4, 13],
        [2, 13],
      ],
    },
    {
      id: "lane",
      vertices: [
        [5, 6],
        [17, 6],
        [17, 17],
        [5, 17],
      ],
    },
  ],
  items: [
    { form: "rest", id: "guest", zones: ["fjord"] },
    { form: "light", id: "beacon", zones: ["fjord"] },
  ],
  features: [
    { id: "ember", kind: "river", crossing: true, zones: ["fjord", "lane"] },
    { id: "west", kind: "clearing", area: 11, zones: ["fjord"] },
  ],
  links: [{ kind: "connect", from: "guest", to: "beacon" }],
  samples: [{ layer: "rock", value: 0.7, at: [0, 9], lineTo: [0, 11] }],
};
it("admits a held-out compact provider proposal and independent manual map to exactly one IR and cold measured world", async () => {
  const kit = await installSiteProviders([districtSitePack]);
  const vocabulary = sketchVocabulary(kit);
  const field = createSitePromptField(vocabulary);
  expect(field.guide).toContain("crossing:true");
  const encoded = field.encode(proposed);
  const sketch = readSiteSketch(encoded, vocabulary);
  expect(sketch).toEqual(manual);
  const head = {
    world: parseDurableId("field:west", ""),
    timeline: parseDurableId("field:birth", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(341),
    catalog: kit.metadata.lock,
  };
  const draft = siteDraft(head, manual);
  const gate = new GenerationGateway(kit.metadata, siteAuthority(head));
  const command = canonicalJson(draft);
  expect(draft.constraints.some((c) => c.op === "site:at")).toBe(false);
  const a = await gate.admit(command),
    b = await gate.admitDraft(siteDraft(head, sketch));
  if (a.kind !== "Admitted" || b.kind !== "Admitted") throw Error(canonicalJson({ a, b }));
  expect(b.hash).toBe(a.hash);
  expect(sketchCandidate(command, vocabulary)).toEqual(manual);
  expect(sketchCandidate(command)).toBeUndefined();
  const journal = new WorldJournal(head);
  const result = await (
    await siteGeneration(journal, undefined, { installation: kit })
  ).handle(command, new AbortController().signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(
    cold,
    undefined,
    await installSiteProviders([districtSitePack]),
  );
  const span = observeRiverSpans(request, plan)?.get("ember");
  if (!span) throw Error("Missing crossing");
  expect(span.stations.every(([x, z]) => x >= 5 && x < 17 && z >= 6 && z < 17)).toBe(true);
  expect(plan.patches?.find((p) => p.id === "west")?.cells).toHaveLength(11);
  for (const row of [9, 10, 11]) expect(plan.tiles[row * 23]?.rock).toBe(0.7);
});
it("does not let old catalogs, unknown features, invalid bridge switches or missing regions imply a crossing", async () => {
  const field = createSitePromptField(
    sketchVocabulary(await installSiteProviders([districtSitePack])),
  );
  expect(sitePromptField.guide).not.toContain("crossing:true");
  expect(() => sitePromptField.encode(proposed)).toThrow();
  for (const bad of [
    { zones: undefined },
    { zones: [] },
    { zones: ["missing"] },
    { zones: ["lane", "lane"] },
    { kind: "lake" },
    { kind: "forest" },
    { crossing: false },
    { crossing: 1 },
    { landing: [2, 4] },
  ]) {
    const row = { id: "r", kind: "river", zones: ["lane"], crossing: true, ...bad };
    expect(() => field.encode({ ...proposed, features: [row] })).toThrow();
  }
});
it("renames terrain and object references atomically, shows hard structured additions, and keeps the source spelling separate", () => {
  const renamed = changeDrawing(manual, "zone.fjord", {
    id: "cove",
    vertices: [
      [0, 0],
      [23, 0],
      [23, 23],
      [0, 23],
    ],
  });
  expect(renamed.features?.map((f) => f.zones)).toEqual([["cove", "lane"], ["cove"]]);
  expect(renamed.items.map((i) => i.zones)).toEqual([["cove"], ["cove"]]);
  expect(() => changeDrawing(renamed, "zone.lane")).toThrow(/ember/u);
  const free: SiteSketch = {
    ...manual,
    features: [
      { id: "ember", kind: "river" },
      { id: "west", kind: "clearing" },
    ],
  };
  const linked = linkedScopes(
    [
      { id: "bridge", op: "district:cross", args: ["ember", { shape: "zone.lane" }] },
      {
        id: "patch",
        op: "district:contains",
        args: ["west", { shape: "zone.fjord" }],
        strength: "soft",
        tier: 0,
        weight: 1,
      },
    ],
    free,
  );
  expect(linked.project(free).features).toEqual([
    { id: "ember", kind: "river", zones: ["lane"], crossing: true },
    { id: "west", kind: "clearing" },
  ]);
  expect(linked.area("ember", "lane") && linked.crossing("ember")).toBe(true);
  expect(() => {
    linked.protect(changeDrawing(free, "zone.lane"));
  }).toThrow(/linked/u);
  expect(() => {
    linked.protect({ ...free, features: [] });
  }).toThrow(/linked/u);
  expect(free.features?.[0]?.zones).toBeUndefined();
});
it("warns about disjoint, bridge, road exclusion and lake masks without falsely reporting acceptance", () => {
  const review = createMapReview();
  expect(review(manual).terrain).toEqual([]);
  const tiny = changeDrawing(manual, "zone.lane", {
    id: "lane",
    vertices: [
      [6, 7],
      [8, 7],
      [8, 8],
      [6, 8],
    ],
  });
  expect(review(tiny).terrain.join()).toContain("ember");
  expect(
    review({ ...tiny, features: [{ id: "oasis", kind: "lake", zones: ["lane"] }] }).terrain.join(),
  ).toContain("2 × 2");
  expect(
    review({
      ...tiny,
      features: [{ id: "meadow", kind: "forest", area: 15, zones: ["lane"] }],
    }).terrain.join(),
  ).toContain("meadow");
  const narrow = changeDrawing(manual, "zone.lane", {
    id: "lane",
    vertices: [
      [6, 7],
      [9, 7],
      [9, 8],
      [6, 8],
    ],
  });
  expect(review(narrow).terrain).toEqual([]);
  expect(
    review({ ...narrow, samples: [{ layer: "road", at: [6, 7], value: 0 }] }).terrain.join(),
  ).toContain("ember");
  const dry = changeDrawing(manual, "zone.lane", {
    id: "lane",
    vertices: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  });
  expect(review(dry).empty).toContain("ember");
});
it("keeps actual river-dependent approaches distinct from ordinary paths in compact, manual and restored editor views", async () => {
  const kit = await installSiteProviders([districtSitePack, traverseSitePack]);
  const vocabulary = sketchVocabulary(kit),
    field = createSitePromptField(vocabulary);
  const link = { kind: "connect" as const, from: "guest", to: "beacon", via: "ember" };
  const directed = { ...manual, links: [{ ...link, distance: 1 }] };
  const raw = { ...proposed, links: [link] };
  const decoded = readSiteSketch(field.encode(raw), vocabulary);
  expect(decoded).toEqual(directed);
  expect(field.guide).toContain("via?");
  expect(Object.values(field.summary(field.encode(raw))).join(" ")).toContain("across ember");
  const head = {
    world: parseDurableId("site:turn", ""),
    timeline: parseDurableId("site:path", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(104),
    catalog: kit.metadata.lock,
  };
  const gate = new GenerationGateway(kit.metadata, siteAuthority(head, kit));
  const draft = siteDraft(head, directed);
  const candidate = canonicalJson(draft);
  const a = await gate.admit(candidate),
    b = await gate.admitDraft(siteDraft(head, decoded));
  if (a.kind !== "Admitted" || b.kind !== "Admitted") throw Error("Could not admit crossing route");
  expect(a.hash).toBe(b.hash);
  expect(sketchCandidate(candidate, vocabulary)).toEqual(directed);
  const prior = sketchVocabulary(await installSiteProviders([districtSitePack]));
  expect(() => createSitePromptField(prior).encode(raw)).toThrow();
  expect(sketchCandidate(candidate, prior)).toBeUndefined();
  for (const mutation of [
    { via: "west" },
    { via: "other" },
    { via: "" },
    { kind: "near" },
    { kind: "servedBy" },
    { distance: 0 },
    { from: "beacon" },
  ])
    expect(() => field.encode({ ...raw, links: [{ ...link, ...mutation }] })).toThrow();
  const journal = new WorldJournal(head);
  const result = await (
    await siteGeneration(journal, undefined, { installation: kit })
  ).handle(candidate, new AbortController().signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  expect(observeRiverSpans(request, plan)?.get("ember")?.routes).toBe(1);
});

it("marks impossible crossing cycles and protects the endpoints of a catalog-owned route without rewriting any link", () => {
  const contact = (from: string, to: string) => ({
    from,
    to,
    kind: "connect" as const,
    distance: 1,
    via: "ember",
  });
  const two: SiteSketch = {
    ...manual,
    items: [...manual.items, { id: "forge", form: "trade" }],
    links: [contact("guest", "beacon"), contact("beacon", "forge")],
  };
  const inspect = createMapReview();
  expect(inspect(two).terrain).toEqual([]);
  const linked = linkedScopes(
    [{ id: "custom", op: "traverse:via", args: [{ ref: "guest" }, { ref: "forge" }, "ember"] }],
    two,
  );
  expect(linked.routed("ember")).toBe(true);
  expect(linked.routed("west")).toBe(false);
  expect(inspect(linked.project(two)).terrain.join(" ")).toContain("cannot alternate banks");
  expect(() => {
    linked.protect({ ...two, items: manual.items });
  }).toThrow(/structured editor/);
  expect(() => {
    linked.protect({ ...two, features: [] });
  }).toThrow(/structured editor/);
  expect(() => {
    linked.protect({ ...two, samples: [] });
  }).not.toThrow();
  expect(two.links).toHaveLength(2);
});
