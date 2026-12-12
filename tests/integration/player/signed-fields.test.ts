import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  regionalSitePack,
  feederSitePack,
  riparianSitePack,
  type SiteInstallation,
  installSiteProviders,
  installedSite,
  siteDraft,
  siteAuthority,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { streetAdvice, roadEnds } from "../../../apps/client/player/site-editor/road-ends";
import { createMapReview } from "../../../apps/client/player/site-editor/vector-review";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { createSitePromptField } from "../../../apps/client/player/site-editor/prompt";

const near = {
  id: "orchard",
  type: "site:Shelter",
  min: [-48, -5],
  end: [-1, 22],
  count: [1, 2],
} as const;
const far = {
  id: "custom",
  type: "built:Housing",
  min: [980_000, -4],
  end: [980_048, 19],
  count: [1, 1],
  floors: [1, 1],
  style: { hue: 256, period: 0.6, richness: 0.7 },
} as const;
const input: SiteSketch = {
  size: 21,
  cellSize: 4.3,
  relief: 1.2,
  vegetation: 0.31,
  rivers: 0,
  lakes: 0,
  style: { period: 0.2, richness: 0.58, hue: 28 },
  items: [{ id: "market", form: "stall" }],
  samples: [{ at: [3, 6], layer: "forest", value: 0.28 }],
  links: [],
  courses: [
    {
      id: "east",
      layer: "road",
      vertices: [
        [0, 7],
        [20, 7],
      ],
    },
  ],
  frontages: [near, far],
};
describe("explicit signed zoning in the composer", () => {
  it("keeps the sparse metric envelope and map edits identical through form, compact proposal and command review", async () => {
    const kit = await installSiteProviders([habitatSitePack, regionalSitePack, siteBuildings]);
    const vocab = sketchVocabulary(kit),
      prompt = createSitePromptField(vocab);
    expect(vocab.streetTypes).toHaveProperty(["site:Shelter"]);
    expect(vocab.streetTypes).toHaveProperty(["built:Housing"]);
    expect(vocab.streetTypes).not.toHaveProperty(["site:Surface"]);
    expect(prompt.guide).toContain("frontages[]");
    const encoded = prompt.encode({
      size: 21,
      cellSize: 4.3,
      vegetation: 0.31,
      relief: 1.2,
      items: [{ id: "market", form: "stall" }],
      samples: [{ at: [3, 6], layer: "forest", value: 0.28 }],
      courses: [
        {
          id: "east",
          layer: "road",
          vertices: [
            [0, 7],
            [20, 7],
          ],
        },
      ],
      frontages: [
        { id: "orchard", type: "site:Shelter", min: [-48, -5], end: [-1, 22], count: [1, 2] },
        {
          id: "custom",
          type: "built:Housing",
          min: [980000, -4],
          end: [980048, 19],
          count: [1, 1],
          floors: [1, 1],
          style: { hue: 256, period: 0.6, richness: 0.7 },
        },
      ],
    });
    const parsed = readSiteSketch(encoded, vocab);
    expect(parsed).toEqual(input);
    expect(prompt.summary(encoded)["Beyond the map"]).toContain("980048");
    const root = {
      world: parseDurableId("frame:field", ""),
      timeline: parseDurableId("test:region", ""),
      catalog: kit.metadata.lock,
      seed: parseWorldSeed(601),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const original = siteDraft(root, input);
    const gate = new GenerationGateway(kit.metadata, siteAuthority(root, kit));
    const wire = canonicalJson(original),
      candidate = sketchCandidate(wire, vocab);
    if (!candidate) throw Error("Lost signed commands");
    expect(candidate).toEqual(input);
    const [manual, offered, opened] = await Promise.all([
      gate.admit(wire),
      gate.admitDraft(siteDraft(root, parsed)),
      gate.admitDraft(siteDraft(root, candidate)),
    ]);
    if (manual.kind !== "Admitted" || offered.kind !== "Admitted" || opened.kind !== "Admitted")
      throw Error("Not admitted");
    expect(manual.hash).toBe(offered.hash);
    expect(manual.hash).toBe(opened.hash);
    const journal = new WorldJournal(root);
    const host = await siteGeneration(journal, undefined, { installation: kit });
    expect((await host.handle(wire, new AbortController().signal)).kind).toBe("Committed");
    const world = await restoreSite(
      WorldJournal.recover(root, journal.captureRootCheckpoint()),
      undefined,
      kit,
    );
    expect(world.plan.districts?.filter((d) => d.zone === far.id)).toHaveLength(1);
    expect(world.plan.placed.map((p) => p.id)).toEqual(["market"]);
    expect(world.plan.size).toBe(input.size);
  });
  it("cannot import a signed operation into a prior edition or authorize a hidden field, local overlap or unbounded overscan", async () => {
    const old = sketchVocabulary(await installedSite());
    expect(old.streetTypes).toBeUndefined();
    expect(createSitePromptField(old).guide).not.toContain("frontages[]");
    expect(() => readSiteSketch(canonicalJson(input), old)).toThrow();
    const active = sketchVocabulary(await installSiteProviders([regionalSitePack]));
    for (const frontages of [
      [near, far],
      [{ ...near, owner: "retained" }],
      [{ ...near, type: "site:Lamp" }],
      [{ ...near, count: [0, 3] }],
      [{ ...near, min: [-1.2, 0] }],
      [{ ...near, end: [2, 2] }],
      [{ ...near, min: [-(2 ** 24), 0] }],
      [{ ...near, min: [-10000, 0] }],
      [{ ...near, id: "hidden." + near.id }],
      [near, { ...near, id: "second" }],
    ]) {
      expect(() => readSiteSketch(canonicalJson({ ...input, frontages }), active)).toThrow();
    }
  });
});

/** A road starts one station short of its district. The brush requests no
 * particular outlet. The strongest supplied facts constrain every other
 * edge cell to remain roadless; no hidden helper edits the open one. */
const open: SiteSketch = {
  size: 15,
  cellSize: 4.3,
  relief: 1.2,
  vegetation: 0.4,
  rivers: 0,
  lakes: 0,
  style: { period: 0.2, richness: 0.58, hue: 28 },
  links: [],
  items: [],
  samples: [
    ...[1, 2].map((x) => ({ at: [x, 7] as const, layer: "road" as const, value: 1 })),
    ...Array.from({ length: 15 }, (_, i) => ({
      at: [0, i] as const,
      layer: "road" as const,
      value: 0,
    })).filter((m) => m.at[1] !== 7),
  ],
  frontages: [
    {
      id: "orchard",
      type: "built:Housing",
      min: [-14, 0],
      end: [0, 15],
      count: [1, 1],
      floors: [1, 1],
    },
  ],
};
const closed: SiteSketch = {
  ...open,
  samples: [...open.samples, { at: [0, 7], layer: "road", value: 0 }],
};

async function attempt(installation: SiteInstallation, sketch: SiteSketch) {
  const root = {
    world: parseDurableId("frame:street", ""),
    timeline: parseDurableId("test:street", ""),
    catalog: installation.metadata.lock,
    seed: parseWorldSeed(127),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const writer = new WorldJournal(root),
    host = await siteGeneration(writer, undefined, { installation });
  const wire = canonicalJson(siteDraft(root, sketch));
  const result = await host.handle(wire, new AbortController().signal);
  if (result.kind !== "Committed") {
    expect(result.kind).toBe("Unresolved");
    expect(result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(writer.head().revision).toBe(0);
    return;
  }
  const cold = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
  return restoreSite(cold, undefined, installation);
}

it("ties hints to the installed solver, never edits an open outlet or upgrades the previous cold edition", async () => {
  const prior = await siteForLock(
    "5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262",
  );
  const packs = [siteBuildings, riparianSitePack, regionalSitePack];
  const current = await installSiteProviders([...packs, feederSitePack]);
  const copy = await installSiteProviders([...packs, { ...feederSitePack }]);
  expect(copy.metadata.lock).toBe(current.metadata.lock);
  const review = createMapReview();
  for (const kit of [prior, copy]) {
    const vocab = sketchVocabulary(kit);
    expect(vocab.feeders).toBeUndefined();
    expect(createSitePromptField(vocab).guide).toContain("Need a road to that edge");
    expect(streetAdvice(open, review(open), vocab.feeders === true)).not.toContain("dry approach");
    expect(await attempt(kit, open)).toBeUndefined();
  }
  const vocab = sketchVocabulary(current),
    prompt = createSitePromptField(vocab);
  expect(vocab.feeders).toBe(true);
  expect(prompt.guide).toContain("Omit unspecified edge pins");
  expect(prompt.guide.length).toBeLessThanOrEqual(10000);
  const source = canonicalJson(open);
  expect(() => readSiteSketch(canonicalJson({ ...open, feeders: true }), vocab)).toThrow();
  const fromPrompt = readSiteSketch(prompt.encode(open), vocab);
  expect(canonicalJson(fromPrompt)).toBe(source);
  expect(roadEnds(open, review(open)).marks).toHaveLength(0);
  expect(streetAdvice(open, review(open), true)).toContain("dry approach");
  expect(streetAdvice(closed, review(closed), true)).toContain("No roads allowed along: west");
  expect(await attempt(current, closed)).toBeUndefined();
  const loaded = await attempt(current, fromPrompt);
  expect(loaded?.plan.feeders).toHaveLength(1);
  expect(loaded?.plan.feeders?.[0]?.port).toBe("road:0:7:-1:0");
  expect(loaded?.request.samples.some((s) => s.at[0] === 0 && s.at[1] === 7)).toBe(false);
  expect(canonicalJson(open)).toBe(source);
  const ordinary = await attempt(prior, {
    ...open,
    samples: [...open.samples, { at: [0, 7], layer: "road", value: 1 }],
  });
  expect(ordinary?.plan.feeders).toBeUndefined();
  expect(ordinary?.plan.districts).toHaveLength(1);
}, 20000);
