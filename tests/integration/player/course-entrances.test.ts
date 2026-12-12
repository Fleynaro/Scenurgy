import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { defaultSiteStock, type SiteSketch, type SketchItem } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteGeneration,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { packs, session } from "../settlement/promenade-session";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  bundledSite,
  routeSite,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { journeyFeedback } from "../../../apps/client/player/site-editor/endpoints";
import { createMapReview } from "../../../apps/client/player/site-editor/vector-review";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { suffix } from "./course-fields-input";

// A dry offset route with two turns. Only the endpoint contract changes.
function survey(stop: Omit<SketchItem, "id" | "pin">, exact = true): SiteSketch {
  return {
    size: 19,
    cellSize: 1.79,
    style: { period: 0.41, richness: 0.5, hue: 211 },
    relief: 0.31,
    vegetation: 0.19,
    lakes: 0,
    rivers: 0,
    samples: [],
    items: [
      { id: "tap", form: "waterSource", pin: [2, 4] },
      { id: "stop", ...stop, pin: [16, 12] },
    ],
    courses: [
      {
        id: "lane",
        layer: "road",
        vertices: [
          [3, 4],
          [9, 4],
          [9, 12],
          [15, 12],
        ],
      },
    ],
    links: [
      {
        from: "tap",
        to: "stop",
        kind: "connect",
        distance: 1,
        ...(exact && { along: { course: "lane", first: 0, last: 3 } }),
      },
    ],
  };
}

async function run(
  sketch: SiteSketch,
  supported: boolean,
  providers: readonly SiteProviderPack[] = packs,
  expectedForm?: string,
) {
  const installation = await installSiteProviders(providers);
  const author = siteAuthoring(() => Promise.resolve(installation));
  const draft = await author.author(
    parseWorldSeed(8104569),
    suffix,
    new Map([["sketch", JSON.stringify(sketch)]]),
  );
  const root = await author.genesis(draft),
    world = new WorldJournal(root);
  const signal = new AbortController().signal;
  await session(async (read) => {
    const gateway = await siteGeneration(world, undefined, { installation, course: read });
    const outcome = await gateway.handle(draft.command, signal);
    if (!supported) {
      expect(outcome).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
      expect(world.batchAtRevision(1)).toBeUndefined();
      return;
    }
    expect(outcome.kind).toBe("Committed");
    const cold = WorldJournal.recover(root, structuredClone(world.captureRootCheckpoint()));
    const { request } = await restoreSite(cold, undefined, installation, { read, signal });
    const stop = request.items.find((item) => item.id === "stop");
    expect(stop?.entrance).toBe(!!sketch.links[0]?.along);
    if (expectedForm) expect(stop?.form).toBe(expectedForm);
  }, providers);
}

it("keeps a marker connection, but distinguishes the same edition’s measured entrance requirement", async () => {
  const vocab = sketchVocabulary(await routeSite());
  expect(sketchVocabulary(await bundledSite()).journeyEnds).toBeUndefined();
  const map = createMapReview(vocab.journeyEnds);
  const ordinary = survey({ form: "lamp" }, false),
    exact = survey({ form: "lamp" });
  expect(map(ordinary).terrain).toEqual([]);
  expect(map(exact).terrain).toContainEqual(
    expect.stringContaining("No measured entrance for stop"),
  );
  await run(ordinary, true);
  await run(exact, false);
}, 20000);

it("treats a dormant service as advisory and really walks after an explicit use", async () => {
  const vocab = sketchVocabulary(await routeSite());
  const feedback = (sketch: SiteSketch) =>
    journeyFeedback(sketch, sketch.links[0], vocab.journeyEnds, vocab.uses);
  const passive = survey({ form: "bench" }),
    active = survey({ form: "bench", uses: ["rest"] });
  expect(feedback(passive).issue).toBe("");
  expect(feedback(passive).hint).toContain("Rest");
  expect(feedback(active)).toEqual({ issue: "", hint: "" });
  expect(feedback(survey({ form: "rest" }))).toEqual({ issue: "", hint: "" });
  await run(passive, false);
  await run(active, true);
}, 20000);

it("does not blacklist lighting when another installed subtype supplies an actual access station", async () => {
  const lamp = defaultSiteStock.rows.find((row) => row.form === "lamp");
  if (!lamp) throw Error("Missing signal geometry");
  const marker: SiteProviderPack = {
    namespace: "keeper",
    version: "1.0.0",
    symbols: [
      { kind: "type", id: "keeper:Beacon", label: "Signal post", parents: ["site:Light"] },
      {
        kind: "provider",
        id: "keeper:attended",
        label: "Attended signal",
        outputs: ["keeper:Beacon"],
      },
    ],
    recipes: [
      {
        ...lamp,
        version: "1",
        type: "keeper:Beacon",
        form: "keeper:attended",
        provider: "keeper:attended",
        entrance: true,
        verify(item, mesh) {
          return mesh.batches.some((batch) =>
            batch.parts.some(
              (part) => part.owner === item.id && part.part === "shaft" && part.faceCount > 0,
            ),
          );
        },
      },
    ],
  };
  const custom = [...packs, marker];
  const installation = await installSiteProviders(custom);
  const vocab = sketchVocabulary(installation);
  expect(sketchVocabulary(await routeSite()).journeyEnds?.light).toEqual([]);
  expect(vocab.journeyEnds?.light).toBeUndefined();
  expect(vocab.journeyEnds?.lamp).toEqual([]);
  expect(vocab.forms["keeper:Beacon"]).toBe("Signal post");
  expect(vocab.journeyEnds?.["keeper:Beacon"]).toBeUndefined();
  await expect(siteForLock(installation.metadata.lock)).rejects.toThrow();
  await run(survey({ form: "keeper:Beacon" }), true, custom, "keeper:attended");
  // The user can ask for the abstract goal alone. The application may not
  // silently substitute the cheaper ordinary lamp during generation or replay.
  await run(survey({ form: "light" }), true, custom, "keeper:attended");
}, 20000);
