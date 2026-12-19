import { expect, it } from "vitest";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import type {
  EquipmentBody,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { discover } from "../../../apps/client/gallery/catalog";
import { RetainedWardrobe } from "../../../apps/client/gallery/retained-wardrobe";
import {
  fitting,
  isGarment,
  withoutGarment,
  type Look,
} from "../../../apps/client/gallery/wardrobe";
import { buildPreview, discoverWardrobe } from "../../../apps/client/gallery/wardrobe-registry";

const installation = discoverWardrobe(
  discover({ "./characters/gallery.ts": () => import("@scenurgy/characters-deprecated-pack/gallery") }),
  {
    "./characters/wearables.ts": () => import("@scenurgy/characters-deprecated-pack/wearables"),
    "./wardrobe/wearables.ts": () => import("@scenurgy/wardrobe-deprecated-pack/wearables"),
    "./star-wars/wearables.ts": () => import("@scenurgy/star-wars-pack/wearables"),
  },
);

/** Resolve the same cards the Outfit panel consumes, not hand-authored fit mocks.
 * @param key - Registered body key.
 * @returns Its exact checked metadata, installed providers and one session. */
async function open(key: string) {
  const registry = await installation;
  const card = registry.catalog.items.find((c) => c.key === key);
  const builder = registry.builders.get(key);
  if (!card?.acceptsEquipment || !builder?.equipmentBody) throw Error("Missing actor");
  const cards = new Map(registry.catalog.items.filter(isGarment).map((c) => [c.wearable.id, c]));
  const cache = new RetainedWardrobe();
  const count = { preparations: 0 };
  const equipmentBody = builder.equipmentBody.bind(builder);
  const tracked: GalleryBuilder = {
    ...builder,
    equipmentBody(values) {
      count.preparations++;
      return equipmentBody(values);
    },
  };
  const live = { ...registry, builders: new Map(registry.builders).set(key, tracked) };
  const show = async (look: Look) => {
    const source = await buildPreview(live, key, look, cache);
    const { transfer, receipt } = cache.delivery(source, source);
    // This is a real transfer, not a deep comparison of borrowed geometry.
    // Detaching even one shared attribute breaks the next pass through inspect.
    const model = structuredClone(source, { transfer });
    if (!model.rig) throw Error("Wardrobe lost its rig");
    expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
    expect(
      model.meshes.every((mesh) => mesh.indices.length && mesh.positions.length && mesh.skin),
    ).toBe(true);
    return { model, receipt, rig: source.rig };
  };
  return { registry, live, card, cards, cache, count, show, builder: tracked };
}

/** @param model - Worker-delivered geometry. @param provider - Canonical installed pin.
 * @returns Actual skin triangles belonging to the addressed piece, not its tags. */
function triangles(model: GalleryModel, provider: string) {
  return model.meshes.reduce(
    (n, m) => n + (m.part.startsWith(provider + "/") ? m.indices.length / 3 : 0),
    0,
  );
}

const matrices = ["characters/human-procedural", "characters/species"].flatMap((key) =>
  ["near", "mid", "far"].map((lod) => ({ key, lod })),
);
it.each(matrices)(
  "refits all wearable slot owners on a retained $key / $lod",
  async ({ key, lod }) => {
    const { registry, cards, card, count, show } = await open(key);
    expect(registry.catalog.warnings).toEqual([]);
    expect(cards.size).toBe(29);
    const values: GalleryValues = {
      ...card.presets[0]?.values,
      lod,
      ...(key === "characters/species" ? { saurian: 0, highElf: 0.42, lynx: 0.23 } : {}),
    };
    const slots = new Set<string>();
    const runners = cards.get("wardrobe.runners");
    if (!runners) throw Error("Missing footwear");
    let first: GalleryModel["rig"];
    for (const [id, garment] of cards) {
      const installed = registry.providers.get(id);
      if (!installed) throw Error("Missing provider: " + id);
      expect(garment.wearable.slots).toEqual(installed.slots);
      for (const slot of installed.slots) slots.add(slot);
      const firstFit = fitting(cards, [], [garment], card.equipmentDefaults);
      // A complete base suit displaces both default layers. Keep a compatible
      // shoe equipped so removing that suit exercises live refit, not Clear.
      const outfit =
        firstFit.outfit.length > 1
          ? firstFit.outfit
          : fitting(cards, firstFit.outfit, [runners]).outfit;
      const look = { key, values, outfit };
      const on = await show(look);
      expect(on.receipt?.reused, id).toBe(first !== undefined);
      first ??= on.rig;
      expect(on.rig, id).toBe(first);
      expect(triangles(on.model, id), id).toBeGreaterThan(0);
      const reduced = withoutGarment(look, id);
      expect(reduced.values).toBe(values);
      expect(reduced.outfit).toHaveLength(outfit.length - 1);
      const off = await show(reduced);
      expect(off.receipt?.reused, id).toBe(true);
      expect(off.receipt?.actor).toBe(on.receipt?.actor);
      expect(off.rig, id).toBe(first);
      expect(triangles(off.model, id)).toBe(0);
      for (const other of reduced.outfit)
        expect(triangles(off.model, other.provider)).toBeGreaterThan(0);
      if (!off.receipt) throw Error("Not resident");
      expect(off.receipt.storageBytes).toBeLessThanOrEqual(8 * 1024 * 1024);
      expect(off.receipt.copiedBytes).toBeGreaterThan(0);
      expect(off.receipt.copiedBytes).toBeLessThanOrEqual(off.receipt.storageBytes);
    }
    expect(slots.size).toBe(12);
    expect(count.preparations).toBe(1);
  },
  45000,
);

it("retains complete checked body settings, invalidates body edits and never reuses an empty outfit", async () => {
  const key = "characters/human-procedural";
  const { card, cards, show, count } = await open(key);
  const glasses = cards.get("wardrobe.glasses");
  if (!glasses) throw Error("Missing eyewear");
  const values = { ...card.presets[0]?.values, lod: "far" };
  const outfit = fitting(cards, [], [glasses], card.equipmentDefaults).outfit;
  const draft = { key, values, outfit };
  const original = await show(draft);
  const edited = await show({ ...draft, values: { ...values, height: 1.92 } });
  expect(edited.receipt?.reused).toBe(false);
  expect(edited.receipt?.actor).not.toBe(original.receipt?.actor);
  const mid = await show({ ...draft, values: { ...values, height: 1.92, lod: "mid" } });
  expect(mid.receipt?.actor).toBe(edited.receipt?.actor);
  expect(mid.rig).not.toBe(edited.rig);
  expect(mid.receipt?.reused).toBe(false);
  const cleared = await show({ ...draft, outfit: [] });
  expect(cleared.receipt).toBeUndefined();
  const reopened = await show(draft);
  expect(reopened.receipt?.reused).toBe(false);
  expect(reopened.rig).not.toBe(original.rig);
  expect(count.preparations).toBe(4);
}, 20000);

it("matches every future rig, HD, seed and actor control and the installed provider by identity", async () => {
  const { builder, cache } = await open("characters/human-procedural");
  const actor = await buildEquipmentBody("human", { lod: "far" });
  const settings = { seed: 8, hd: "eco", skeleton: "biped", lod: "far" };
  let calls = 0;
  const source: GalleryBuilder = {
    ...builder,
    equipmentBody() {
      calls++;
      return actor;
    },
  };
  // A synthetic provider can vary a rig even when the old ID is repeated.
  // The helper receives checked values, so include legal future controls too.
  const apply = async (key: string, values: GalleryValues, provider = source) => {
    const model = await cache.fit(key, provider, values, (b) => ({ ...b.model }));
    const { receipt } = cache.delivery(model, model);
    return receipt?.reused;
  };
  expect(await apply("one", settings)).toBe(false);
  expect(await apply("one", { ...settings })).toBe(true);
  expect(await apply("two", settings)).toBe(false);
  expect(await apply("two", { ...settings, hd: "high" })).toBe(false);
  expect(await apply("two", { ...settings, hd: "high", skeleton: "biped.v2" })).toBe(false);
  expect(await apply("two", { ...settings, seed: 7, hd: "high", skeleton: "biped.v2" })).toBe(
    false,
  );
  expect(
    await apply("two", { ...settings, seed: 7, hd: "high", skeleton: "biped.v2" }, { ...source }),
  ).toBe(false);
  expect(calls).toBe(6);
});

it("charges aliasing by backing store and refuses a tiny slice of an over-budget buffer", async () => {
  const { builder, cache } = await open("characters/human-procedural");
  const source = await buildEquipmentBody("human", { lod: "far" });
  const data = new ArrayBuffer(1024);
  const withAlias = (allocation: ArrayBuffer): EquipmentBody => ({
    ...source,
    model: {
      ...source.model,
      meshes: source.model.meshes.map((m, i) =>
        i > 1 ? m : { ...m, flow: new Float32Array(allocation, i * 8, 2) },
      ),
    },
  });
  const fit = async (candidate: EquipmentBody) => {
    cache.clear();
    const model = await cache.fit(
      "budget",
      { ...builder, equipmentBody: () => candidate },
      {},
      (b) => ({ ...b.model }),
    );
    return cache.delivery(model, model);
  };
  const base = await fit(source);
  const alias = await fit(withAlias(data));
  if (!alias.receipt || !base.receipt) throw Error("Missed small allocation");
  expect(alias.receipt.storageBytes - base.receipt.storageBytes).toBe(data.byteLength);
  expect(alias.receipt.copiedBytes - base.receipt.copiedBytes).toBe(data.byteLength);
  expect(alias.transfer).not.toContain(data);
  const excessive = new ArrayBuffer(8 * 1024 * 1024);
  const large = await fit(withAlias(excessive));
  expect(large.receipt).toBeUndefined();
  expect(large.transfer.filter((buffer) => buffer === excessive)).toHaveLength(1);
});

it("rejects stale admission and detached arrays without poisoning the next fit", async () => {
  const { builder, cache } = await open("characters/human-procedural");
  const source = await buildEquipmentBody("human", { lod: "far" });
  let resume: ((b: EquipmentBody) => void) | undefined;
  const delayed = new Promise<EquipmentBody>((done) => {
    resume = done;
  });
  const slow = cache.fit("prior", { ...builder, equipmentBody: () => delayed }, {}, (b) => ({
    ...b.model,
  }));
  let next = source;
  const fresh = { ...builder, equipmentBody: () => next };
  const fit = () => cache.fit("active", fresh, {}, (b) => ({ ...b.model }));
  const now = await fit();
  expect(cache.delivery(now, now).receipt?.reused).toBe(false);
  const borrowed = cache.delivery({ ...now }, now);
  expect(borrowed.receipt).toBeUndefined();
  expect(borrowed.transfer).toHaveLength(0);
  if (!resume) throw Error("Pending fit not initialized");
  resume(await buildEquipmentBody("human", { lod: "far" }));
  const stale = await slow;
  expect(cache.delivery(stale, stale).receipt).toBeUndefined();
  const current = await fit();
  expect(cache.delivery(current, current).receipt?.reused).toBe(true);
  const buffer = source.model.meshes[0]?.positions.buffer;
  if (!(buffer instanceof ArrayBuffer)) throw Error("Missing stream");
  structuredClone(buffer, { transfer: [buffer] });
  next = await buildEquipmentBody("human", { lod: "far" });
  const replacement = await fit();
  expect(cache.delivery(replacement, replacement).receipt?.reused).toBe(false);
  expect(replacement.rig).toBe(next.model.rig);
  expect(replacement.rig).not.toBe(current.rig);
  // Even when a provider itself returns damaged data the original rig
  // validation must refuse to transfer it.
  cache.clear();
  next = source;
  const detached = await fit();
  expect(() => cache.delivery(detached, detached)).toThrow(/deformation/iu);
});

it("does not skip physical rejection or pin validation when the actor has been admitted", async () => {
  const key = "characters/species";
  const { card, cards, show, count } = await open(key);
  const helmet = cards.get("star-wars.classic.helmet"),
    shoes = cards.get("wardrobe.runners");
  if (!helmet || !shoes) throw Error("Missing fit probes");
  const values = { ...card.presets[0]?.values, saurian: 0, drake: 1, lod: "far" };
  const outfit = fitting(cards, [], [shoes], card.equipmentDefaults).outfit;
  const initial = await show({ key, values, outfit });
  const blocked = fitting(cards, outfit, [helmet]).outfit;
  await expect(show({ key, values, outfit: blocked })).rejects.toThrow(/crown/iu);
  await expect(
    show({ key, values, outfit: outfit.map((piece) => ({ ...piece, providerVersion: "stale" })) }),
  ).rejects.toThrow(/version/iu);
  const recovered = await show({ key, values, outfit });
  expect(recovered.receipt?.reused).toBe(true);
  expect(recovered.rig).toBe(initial.rig);
  expect(count.preparations).toBe(1);
});
