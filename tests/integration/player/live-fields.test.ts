import { expect, it } from "vitest";
import { author, canonicalJson, decodeStrictJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  districtSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  strataSitePack,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { site, siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  playerCapabilities,
  promptCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { createSitePromptField } from "../../../apps/client/player/site-editor/prompt";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { changeDrawing } from "../../../apps/client/player/site-editor/vector-review";
import {
  bundledSite,
  retainedSites,
  routeSite,
} from "../../../apps/client/composition/site-installation";
import { promptWorld } from "../../../apps/client/player/prompt-world";
import {
  validateWorldRequest,
  worldMessages,
} from "../../../apps/world-host/director-translation/world-prompt";
import { clearing, nonce, treeSeed } from "./live-field-input";
import { sample, seed, suffix } from "./course-fields-input";
import { packs, session } from "../settlement/promenade-session";
import type { SiteSketch } from "@scenurgy/settlement-pack";

const signal = new AbortController().signal,
  load = () => installSiteProviders([districtSitePack, strataSitePack]);
const manual = new Map([["sketch", canonicalJson(clearing)]]);
/** Bind a local test-only authoring allowlist. The actual form, compact
 * translator, catalog discovery, parsing and admission remain unchanged.
 * @param kit - Isolated catalog never added to the public menu.
 * @param scope - Actual translation channel.
 * @param data - Scripted reply, never a claim about a live model. */
async function translate(
  kit: SiteInstallation,
  scope: "auto" | "selected" | "director",
  data: object,
) {
  const candidate = { ...site, ...siteAuthoring(() => Promise.resolve(kit)) };
  const available = playerCapabilities.map((entry) => (entry === site ? candidate : entry));
  const guides: string[] = [];
  const offer = await promptWorld(
    kit.promenades
      ? "Require the designated bridge, then a denser patch of woodland inside the cape."
      : "Provide lighting in the clearing but keep the marked tree.",
    kit.promenades ? seed : treeSeed,
    scope,
    available,
    candidate,
    {
      translate(input) {
        validateWorldRequest(JSON.parse(input));
        guides.push(
          worldMessages(input)
            .map((message) => message.content)
            .join("\n"),
        );
        return Promise.resolve(canonicalJson({ ...data, assumptions: [] }));
      },
    },
    signal,
  );
  expect(guides).toHaveLength(1);
  expect(guides[0]).toContain(scope === "director" ? "strata:field" : "zoneFields[]");
  if (kit.promenades)
    expect(guides[0]).toContain(scope === "director" ? "promenade:along" : "along:{");
  expect(guides[0]?.length).toBeLessThan(scope === "director" ? 21000 : 10000);
  if (offer.kind !== "offer") throw Error("Missing measured field offer");
  expect(offer.capability).toBe(candidate);
  expect(offer.request.ir?.catalog).toBe(kit.metadata.lock);
  return offer;
}
it("round-trips exact live defaults through the manual field, an independent Director input and the optional translator", async () => {
  const kit = await load(),
    vocabulary = sketchVocabulary(kit),
    editor = siteAuthoring(() => Promise.resolve(kit));
  const request = await editor.author(treeSeed, nonce, manual);
  const genesis = await editor.genesis(request);
  const { zoneFields: rules, ...ordinary } = clearing;
  expect(rules).toHaveLength(3);
  const base = siteDraft(genesis, ordinary);
  const position = base.constraints.findIndex((c) => c.op === "site:paint");
  expect(position).toBeGreaterThan(0);
  const direct = canonicalJson({
    ...base,
    constraints: [
      ...base.constraints.slice(0, position),
      author.require(
        "stratum.0",
        "strata:field",
        author.shape("zone.cape"),
        "forest",
        0.3141592653589793,
      ),
      author.require("stratum.1", "strata:field", author.shape("zone.cape"), "height", 0.35),
      author.require("stratum.2", "strata:field", author.shape("zone.yard"), "forest", 0),
      ...base.constraints.slice(position),
    ],
  });
  expect(request.command).toBe(direct);
  expect((await editor.review(request, direct)).hash).toBe(request.hash);
  const response = { kind: "form", type: "site", values: { sketch: clearing } };
  const auto = await translate(kit, "auto", response),
    selected = await translate(kit, "selected", response);
  const { commit, ...intent } = JSON.parse(auto.intent) as Record<string, unknown>;
  expect(commit).toMatchObject({ allowPartial: false });
  const detailed = await translate(kit, "director", { kind: "intent", intent });
  for (const offer of [selected, detailed])
    expect(decodeStrictJson(offer.intent)).toEqual(decodeStrictJson(auto.intent));
  expect(auto.summary).toMatchObject({
    "Region defaults": "cape · Forest 0.3141592653589793, Elevation 0.35; yard · Forest 0",
    Regions: "cape · service; yard · local defaults",
    "Painted layers": "Forest",
  });
  const restored = await detailed.capability.editFields?.recover(detailed.request);
  if (!restored || !auto.values) throw Error("Measured field did not reopen");
  expect(readSiteSketch(restored.get("sketch") ?? "", vocabulary)).toEqual(clearing);
  for (const draft of [auto.values, restored])
    expect((await editor.author(treeSeed, nonce, draft)).hash).toBe(request.hash);
  const world = new WorldJournal(genesis);
  const host = await siteGeneration(world, undefined, { installation: kit });
  expect((await host.handle(direct, signal)).kind).toBe("Committed");
  const cold = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
  const { plan } = await restoreSite(
    cold,
    undefined,
    await installSiteProviders([strataSitePack, districtSitePack]),
  );
  expect(plan.tiles[17 * 8 + 4]?.vegetation).toBe(0.67);
  expect(plan.tiles[17 * 8 + 5]?.vegetation).toBe(0);
  expect(plan.tiles[17 * 8 + 2]?.vegetation).toBe(0.3141592653589793);
}, 20000);

it("changes the linked shape identity precisely once and never leaves an orphaned local field", async () => {
  const yard = clearing.zones?.[1];
  if (!yard) throw Error("Missing fixture shape");
  expect(() => changeDrawing(clearing, "zone.yard")).toThrow(/defaults/u);
  const next = changeDrawing(clearing, "zone.yard", { ...yard, id: "entrance" });
  expect(next.samples).toBe(clearing.samples);
  expect(next.zoneFields).toEqual([
    ...(clearing.zoneFields?.slice(0, 2) ?? []),
    { zone: "entrance", layer: "forest", value: 0 },
  ]);
  const vocab = sketchVocabulary(await load());
  expect(readSiteSketch(canonicalJson(next), vocab)).toEqual(next);
  expect(clearing.zoneFields?.[2]?.zone).toBe("yard");
  const field = createSitePromptField(vocab);
  for (const invalid of [
    [{ zone: "no", layer: "forest", value: 0.8 }],
    [{ zone: "yard", layer: "rock", value: 1.1 }],
    [{ zone: "yard", layer: "forest", value: false }],
    [{ zone: "yard", layer: "road", value: 0.2 }],
    [{ zone: "yard", layer: "clear", value: 1, weight: 0.5 }],
    [{ zone: "yard", layer: "height" }],
    [{ zone: "yard", layer: "rain", value: 1 }],
    [
      { zone: "yard", layer: "forest", value: 0 },
      { zone: "yard", layer: "forest", value: 1 },
    ],
    Array.from({ length: 113 }, () => ({ zone: "yard", layer: "forest", value: 0 })),
  ]) {
    const damaged = { ...clearing, zoneFields: invalid };
    expect(() => field.encode(damaged)).toThrow();
    expect(() => readSiteSketch(canonicalJson(damaged), vocab)).toThrow();
  }
});

it("will not let the active tools or retained saves silently reinterpret a zoned field as ordinary paint", async () => {
  const editor = siteAuthoring(load);
  const request = await editor.author(treeSeed, nonce, manual);
  for (const kit of [await bundledSite(), await routeSite(), ...(await retainedSites())]) {
    const vocabulary = sketchVocabulary(kit);
    const field = createSitePromptField(vocabulary);
    expect(field.guide).not.toContain("zoneFields");
    expect(() => field.encode(clearing)).toThrow();
    expect(sketchCandidate(request.command, vocabulary)).toBeUndefined();
  }
  expect(() => promptCapabilities({ ...site, ...editor })).toThrow(/Unregistered/u);
}, 20000);

it("moves only a child field beside a measured trip, rebinds both profiles and rechecks the native walk", async () => {
  const installed = [...packs, strataSitePack],
    kit = await installSiteProviders(installed);
  const editor = siteAuthoring(() => Promise.resolve(kit));
  const wood = (left: number) => ({
    id: "wood",
    vertices: [
      [left, 1],
      [left + 2, 1],
      [left + 2, 3],
      [left, 3],
    ] as const,
  });
  let sketch: SiteSketch = {
    ...sample,
    zones: [
      ...(sample.zones ?? []),
      {
        id: "bank",
        vertices: [
          [0, 0],
          [7, 0],
          [7, 4],
          [0, 4],
        ],
      },
      wood(1),
    ],
    zoneFields: [
      { zone: "bank", layer: "forest", value: 0.23 },
      { zone: "wood", layer: "forest", value: 0.78 },
    ],
    samples: [...sample.samples, { at: [2, 1], layer: "forest", value: 0.54 }],
  };
  for (const left of [1, 4]) {
    if (left !== 1) sketch = changeDrawing(sketch, "zone.wood", wood(left));
    const request = await editor.author(seed, suffix, new Map([["sketch", canonicalJson(sketch)]]));
    const root = await editor.genesis(request);
    const response = { kind: "form", type: "site", values: { sketch } };
    const auto = await translate(kit, "auto", response),
      sel = await translate(kit, "selected", response);
    const { commit, ...intent } = JSON.parse(auto.intent) as Record<string, unknown>;
    expect(commit).toMatchObject({ allowPartial: false });
    const director = await translate(kit, "director", { kind: "intent", intent });
    const restored = await director.capability.editFields?.recover(director.request);
    if (!restored || !auto.values || !sel.values) throw Error("Lost the joint form");
    for (const body of [restored, auto.values, sel.values])
      expect((await editor.author(seed, suffix, body)).hash).toBe(request.hash);
    const world = new WorldJournal(root);
    // This test deliberately assembles the grant independently. The isolated
    // reader owns fresh contacts for exactly these four opt-in suppliers.
    await session(async (read) => {
      const gateway = await siteGeneration(world, undefined, { installation: kit, course: read });
      const result = await gateway.handle(request.command, signal);
      expect(result.kind).toBe("Committed");
      const cold = WorldJournal.recover(root, structuredClone(world.captureRootCheckpoint()));
      const { plan } = await restoreSite(cold, undefined, kit, { read, signal });
      expect(plan.tiles[17 + 2]?.vegetation).toBe(0.54);
      expect(plan.tiles[17 + 1]?.vegetation).toBe(left === 1 ? 0.78 : 0.23);
      expect(plan.tiles[17 + 5]?.vegetation).toBe(left === 4 ? 0.78 : 0.23);
    }, installed);
  }
}, 30000);
