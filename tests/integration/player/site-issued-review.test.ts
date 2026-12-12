import { expect, it, vi } from "vitest";
import { canonicalJson, GenerationGateway, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site, siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { largeLinkedDraft, newReviewHue, surveyMin } from "./large-linked-review-input";

it("issues an immutable original once and still independently re-admits a large retained round trip", async () => {
  const kit = await bundledSite();
  const { context, root, command, sketch } = largeLinkedDraft(kit);
  const stop = new AbortController().signal;
  const host = await installedWorldGeneration();
  const original = new WorldJournal(root);
  const outcome = await host.handle(original, command, stop);
  expect(outcome).toMatchObject({ kind: "Committed" });
  const originalPlan = (await restoreSite(original, undefined, kit)).plan;
  expect(originalPlan.placed).toHaveLength(9);

  const observe = vi.spyOn(GenerationGateway.prototype, "admit");
  try {
    const request = await site.review(context, command);
    // Exercise the exact fallback order of the ordinary Edit spatial sketch action.
    expect(await site.editFields?.recover(request)).toBeUndefined();
    const linked = await site.editFields?.link?.(request);
    if (!linked) throw Error("Expected the exact surveyed box linked");
    expect(linked.descriptors.map(({ name }) => name)).toEqual([
      "footing-boundary · site:inside",
      "Shape · survey-footings",
    ]);
    expect(observe.mock.calls).toHaveLength(2);
    expect(observe.mock.calls.filter(([wire]) => wire === command)).toHaveLength(1);
    expect(Object.isFrozen(request)).toBe(true);
    expect(Object.isFrozen(request.identity)).toBe(true);
    expect(request.ir?.shapes["survey-footings"]?.kind).toBe("volume");
    expect(Object.isFrozen(request.ir?.shapes["survey-footings"])).toBe(true);
    const untouched = await linked.author(
      context.seed,
      context.identity.world.slice("player:world-".length),
      linked.fields,
    );
    expect(untouched.hash).toBe(request.hash);
    expect(untouched.command).toContain(surveyMin);
    const repeated = new WorldJournal(root);
    expect(await host.handle(repeated, untouched.command, stop)).toMatchObject({
      kind: "Committed",
    });
    expect((await restoreSite(repeated, undefined, kit)).plan).toEqual(originalPlan);

    const fields = readSiteSketch(linked.fields.get("sketch") ?? "", sketchVocabulary(kit));
    // The canonical command groups paint by channel and orders shape keys.
    // Those two sets need not preserve insertion order; positional roles do.
    expect({ ...fields, zones: undefined, samples: undefined }).toEqual({
      ...sketch,
      zones: undefined,
      samples: undefined,
    });
    expect((fields.zones ?? []).map((shape) => canonicalJson(shape)).sort()).toEqual(
      (sketch.zones ?? []).map((shape) => canonicalJson(shape)).sort(),
    );
    expect(fields.samples.map((sample) => canonicalJson(sample)).sort()).toEqual(
      sketch.samples.map((sample) => canonicalJson(sample)).sort(),
    );
    const changed = await linked.author(
      context.seed,
      "64e72815-6231-4d4a-8887-9ebd72e8da03",
      new Map([
        ["sketch", canonicalJson({ ...fields, style: { ...fields.style, hue: newReviewHue } })],
      ]),
    );
    const newRoot = await site.genesis(changed);
    const next = new WorldJournal(newRoot);
    expect(await host.handle(next, changed.command, stop)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(newRoot, structuredClone(next.captureRootCheckpoint()));
    const { plan } = await restoreSite(cold, undefined, kit);
    expect(plan.placed).toHaveLength(9);
    expect(plan.placed.every(({ style }) => style.hue === newReviewHue)).toBe(true);
    expect(plan.placed.find(({ id }) => id === "bell")?.at).toEqual([7, 29]);

    // This authority proof is private to the issuer. Even a byte-identical
    // clone or the same installation via a different author must re-check.
    observe.mockClear();
    expect(await site.editFields?.link?.({ ...request })).toBeDefined();
    expect(observe.mock.calls.filter(([wire]) => wire === command)).toHaveLength(1);
    observe.mockClear();
    const stranger = siteAuthoring(() => Promise.resolve(kit));
    expect(await stranger.editFields?.link?.(request)).toBeDefined();
    expect(observe.mock.calls.filter(([wire]) => wire === command)).toHaveLength(1);
    await expect(
      site.editFields?.link?.({ ...request, hash: "0".repeat(64) }),
    ).resolves.toBeUndefined();
    await expect(
      site.editFields?.link?.({ ...request, command: command.replace("86.49", "90.25") }),
    ).resolves.toBeUndefined();
    const other = allocatePlayerDraft(
      parseWorldSeed(21759437),
      "729bd7b4-2d1a-4c31-896d-e389dd5a8293",
    );
    await expect(site.editFields?.link?.({ ...request, ...other })).rejects.toMatchObject({
      path: "/world",
    });
    const changingCaller = structuredClone(context);
    const pending = site.review(changingCaller, command);
    // The caller can change its own data during asynchronous hashing. It
    // cannot change the authority snapshot or turn an old receipt into a new one.
    expect(Reflect.set(changingCaller.identity, "world", other.identity.world)).toBe(true);
    const isolated = await pending;
    expect(isolated.identity).toEqual(context.identity);
    expect(Reflect.set(isolated.identity, "world", other.identity.world)).toBe(false);
    expect(Reflect.set(isolated, "hash", "f".repeat(64))).toBe(false);
    expect(await site.editFields?.link?.(isolated)).toBeDefined();
  } finally {
    observe.mockRestore();
  }
}, 20_000);
