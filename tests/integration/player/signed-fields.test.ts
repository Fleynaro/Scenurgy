import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { Telemetry } from "@scenurgy/telemetry";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  planSiteFrontier,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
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
  siteLayoutCapability,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { streetAdvice, roadEnds } from "../../../apps/client/player/site-editor/road-ends";
import { createMapReview } from "../../../apps/client/player/site-editor/vector-review";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { createSitePromptField } from "../../../apps/client/player/site-editor/prompt";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { materializeSite, openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";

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

/** Run the same Composer authoring and reviewed snapshot delivery as the player.
 * The only local stand-in is Worker scheduling; hashes and transfers are real.
 * @param installation - Trusted host edition, not a claim inside the form.
 * @param sketch - The normal spatial editor input.
 * @param reader - Independently reconstructed worker and archive reader edition.
 * @returns The recovered signed survey or no publication at all. */
async function attempt(installation: SiteInstallation, sketch: SiteSketch, reader = installation) {
  const seed = parseWorldSeed(127),
    suffix = "cf2d2461-0c65-4a6d-a3bb-5b964ea3606f",
    editor = siteAuthoring(() => Promise.resolve(installation));
  const draft = await editor.author(seed, suffix, new Map([["sketch", canonicalJson(sketch)]])),
    root = await editor.genesis(draft),
    writer = new WorldJournal(root),
    before = writer.snapshot(),
    signal = new AbortController().signal;
  // The advanced review can assert revision zero. The ordinary sketch has no
  // revision condition, so only this reviewed form can use the exact snapshot fence.
  const approved = await editor.review(
    draft,
    draft.command.replace('"schemaVersion":1', '"schemaVersion":1,"expectedRevision":0'),
  );
  const telemetry = new Telemetry("test.signed.authoring", false),
    span = telemetry.start("signed.review.delivery"),
    trace = telemetry.inject(span),
    channel = transport(telemetry, reader);
  try {
    const gateway = new InstalledLayoutRegistry([
      siteLayoutCapability(installation, (r, stop, observation) =>
        planSite(channel.pool, r, telemetry, trace, stop, observation, root.catalog),
      ),
    ]);
    const result = await gateway.handle(writer, approved.command, signal, {
      ...before,
      hash: approved.hash,
    });
    expect(channel.sent.length, canonicalJson(result)).toBeGreaterThan(0);
    expect(channel.detached()).toBe(true);
    if (result.kind !== "Committed") {
      expect(result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
      expect(writer.head()).toBe(before.head);
      expect(writer.read()).toBe(before.view);
      expect(writer.batches(undefined, 2)).toEqual([]);
      expect(writer.commandReceipts(undefined, 2)).toEqual([]);
      return;
    }
    expect(result.outcome.hash).toBe(approved.hash);
    const saved = structuredClone(writer.captureRootCheckpoint()),
      historical = WorldJournal.recover(root, saved);
    expect(saved.batches).toHaveLength(1);
    expect(saved.batches[0]).toMatchObject({ priorRevision: 0, outcome: { hash: approved.hash } });
    expect(saved.receipts[0]).toMatchObject({ kind: "Committed", writerEpoch: root.writerEpoch });
    expect(historical.captureRootCheckpoint()).toEqual(saved);
    const cold = historical.fork(parseDurableId("test:signed-authoring-cold", ""));
    expect(cold.head()).toMatchObject({
      world: root.world,
      revision: saved.head.revision,
      parent: { timeline: root.timeline, revision: saved.head.revision },
    });
    expect(cold.head().timeline).not.toBe(root.timeline);
    for (const owner of Object.values(result.outcome.bindings)) {
      const original = writer.read().asset(owner);
      expect(original).toBeDefined();
      expect(cold.read().asset(owner)).toEqual(original);
    }
    const recovered = await restoreSite(cold, undefined, reader);
    const fields = await editor.editFields?.recover(draft);
    if (!fields)
      throw Error("The signed sketch cannot be reopened without reinterpreting its grant");
    expect((await editor.author(seed, suffix, fields)).hash).toBe(draft.hash);
    return { ...recovered, catalog: root.catalog };
  } finally {
    channel.pool.dispose();
    span.end();
  }
}

/** Inspect the detached near road and parcel streams through the ordinary cold
 * reader. Shapes and metadata alone cannot attest the seam or an exterior lot.
 * @param saved - The replayed committed survey.
 * @param kit - Exact independent owner of the cold projection. */
async function checkColdSeam(
  saved: NonNullable<Awaited<ReturnType<typeof attempt>>>,
  kit: SiteInstallation,
) {
  const { request, plan, catalog } = saved,
    field = planSiteFrontier(request, plan, kit.stock, kit),
    plot = plan.districts?.[0],
    stamp = plan.feeders?.[0];
  if (!plot || !stamp || field.kind !== "Planned") throw Error("No checked signed assignment");
  const port = field.ports.find((p) => p.id === stamp.port);
  if (!port) throw Error("No retained feeder outlet");
  const signal = new AbortController().signal,
    telemetry = new Telemetry("test.signed.authoring.cold", false),
    span = telemetry.start("signed.detached.read"),
    trace = telemetry.inject(span),
    channel = transport(telemetry, kit),
    block = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
  try {
    const mouth: Cell = [port.at[0] + port.out[0], port.at[1] + port.out[1]];
    expect(field.sample(...mouth)).toMatchObject({ road: true, water: false, port: stamp.port });
    expect(field.sample(...plot.front)).toMatchObject({
      road: true,
      water: false,
      port: stamp.port,
    });
    const retained = await materializeSite(
      channel.pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      catalog,
    );
    const local = await readSiteSurfaces(retained, plan, signal);
    expect(
      supportsDryApproaches(
        field,
        retained,
        local?.contacts.find((p) => p.owner === null),
      ),
    ).toBe(true);
    const read = await openFrontierReader(channel.pool, request, field, telemetry, trace, catalog);
    const addresses = [block(mouth), block(plot.front), block(plot.item.at)];
    for (const at of new Map(addresses.map((cell) => [cell.join(":"), cell])).values()) {
      const { geometry } = await read(at, signal);
      if (!geometry) throw Error("Expected signed geometry, not a retained block");
      expect(verifyFrontierStock(field, at, geometry)).toBe(true);
      expect(supportsFrontierArms(field, at, geometry)).toBe(true);
      const owner = field.growth?.at(at)?.item;
      const contact = await readSiteSurfaces(
        geometry,
        { size: frontierSide, cellSize: plan.cellSize, placed: owner ? [owner] : [] },
        signal,
      );
      expect(
        supportsDryApproaches(
          field,
          geometry,
          contact?.contacts.find((p) => p.owner === null),
          at,
        ),
      ).toBe(true);
      if (owner) {
        expect(owner.id).toBe(plot.item.id);
        expect(contact?.contacts.find((p) => p.owner === owner.id)?.indices.length).toBeGreaterThan(
          0,
        );
      }
    }
    expect(channel.detached()).toBe(true);
    expect(channel.packets.filter((n) => n > 0).length).toBeGreaterThan(1);
  } finally {
    channel.pool.dispose();
    span.end();
  }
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
  const independent = await installSiteProviders([feederSitePack, ...packs].reverse());
  expect(independent).not.toBe(current);
  expect(independent.metadata.lock).toBe(current.metadata.lock);
  const withLocal: SiteSketch = {
    ...fromPrompt,
    items: [{ id: "watch", form: "light", pin: [10, 10] }],
  };
  const loaded = await attempt(current, withLocal, independent);
  if (!loaded) throw Error("The authorized feeder did not publish its complete survey");
  expect(loaded.plan.placed.map((p) => p.id)).toEqual(["watch"]);
  expect(loaded.plan.feeders).toHaveLength(1);
  expect(loaded.plan.feeders?.[0]?.port).toBe("road:0:7:-1:0");
  expect(loaded.request.samples.some((s) => s.at[0] === 0 && s.at[1] === 7)).toBe(false);
  await checkColdSeam(loaded, independent);
  expect(canonicalJson(open)).toBe(source);
  const ordinary = await attempt(prior, {
    ...open,
    samples: [...open.samples, { at: [0, 7], layer: "road", value: 1 }],
  });
  expect(ordinary?.plan.feeders).toBeUndefined();
  expect(ordinary?.plan.districts).toHaveLength(1);
}, 20000);
