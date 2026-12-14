import { expect, it } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { discover } from "../../apps/client/gallery/catalog";

const card: GalleryBuilder = {
  id: "item",
  name: "Instrument",
  category: "Lab",
  description: "An independently discovered instrument.",
  tags: [],
  fields: [],
  presets: [{ name: "Classic", description: "Reference shape.", values: {} }],
  build() {
    throw Error("Catalog discovery must not build geometry.");
  },
};

it("bounds pack import fan-out without serializing admission or changing deterministic order", async () => {
  const names = ["i", "e", "b", "j", "h", "c", "g", "d", "f", "a"];
  const called: string[] = [];
  const settled: string[] = [];
  let active = 0;
  let peak = 0;
  const module = { default: [card] };
  function load(name: string) {
    called.push(name);
    if (name === "c") throw Error("Synchronous loader failure");
    peak = Math.max(peak, ++active);
    // Let a later path settle first without using timers, sleeps, or a busy loop.
    const ready =
      name === "a" ? Promise.resolve().then(() => Promise.resolve()) : Promise.resolve();
    return ready.then(() => {
      active--;
      settled.push(name);
      if (name === "d") throw Error("Rejected dynamic import");
      return module;
    });
  }
  const packs = Object.fromEntries(
    names.map((name) => ["../" + name + "/gallery.ts", () => load(name)]),
  );
  const { catalog, builders } = await discover(packs);
  expect(peak).toBe(3);
  expect(active).toBe(0);
  expect(called).toEqual([...names].sort());
  expect(settled[0]).toBe("b");
  const admitted = ["a", "b", "e", "f", "g", "h", "i", "j"].map((name) => name + "/item");
  expect(catalog.items.map((item) => item.key)).toEqual(admitted);
  expect([...builders.keys()]).toEqual(admitted);
  expect(catalog.warnings).toEqual(["Could not load pack c", "Could not load pack d"]);
  expect((await discover({})).catalog.items).toEqual([]);
});
