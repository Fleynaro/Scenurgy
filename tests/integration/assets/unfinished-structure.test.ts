import { expect, it } from "vitest";
import cards from "@scenurgy/buildings-pack/gallery";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { survey as block } from "@scenurgy/buildings-pack/apartments/survey";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import { construction, survey as house } from "@scenurgy/buildings-pack/houses/construction";
import type { Draft } from "@scenurgy/buildings-pack/houses/draft";

it("keeps the normal building at zero, rejects invalid pins, and removes the unbuilt portal", () => {
  for (const decode of [decodeApartment, decodeHouse]) {
    expect(decode({})).toEqual(decode({ unfinished: 0 }));
    for (const unfinished of [NaN, -0.01, 1.01, "0"])
      expect(() => decode({ unfinished })).toThrow();
  }
  const draft = construction(decodeHouse({ unfinished: 0.45, interior: true }), 34);
  expect(draft.attachments).toHaveLength(0);
  expect(draft.supports).toHaveLength(1);
  expect(draft.colliders.length).toBeGreaterThan(6);
  for (const lod of draft.lods) expect(lod.ports).toEqual(["site"]);
});

it("erects real decks, posts and infill in the same sequence at all distances", () => {
  for (const build of [
    (unfinished: number, lod: number) =>
      house(decodeHouse({ floors: 4, interior: true, unfinished }), 35, lod),
    (unfinished: number, lod: number) => {
      const { d, entries, area } = block(
        decodeApartment({ floors: 4, sections: 2, footprint: "ell", interior: true, unfinished }),
        35,
        lod,
      );
      expect(entries).toHaveLength(0);
      expect(area).toBeGreaterThan(0);
      return d;
    },
  ]) {
    let previous = -1;
    for (const unfinished of [1, 0.9, 0.6, 0.4, 0.273, 0.1]) {
      const draft = build(unfinished, 0);
      const stock = (d: Draft) => d.shapes.filter((s) => s.options.solid);
      const deck = stock(draft);
      const top = Math.max(...deck.map((s) => s.center[1] + s.size[1] / 2));
      expect(top).toBeGreaterThan(previous);
      previous = top;
      expect(deck.some((s) => s.type === "Column")).toBe(unfinished < 1);
      if (unfinished === 0.1) expect(deck.some((s) => s.finish === "brick")).toBe(true);
      expect(draft.shapes.some((s) => s.finish === "glass" || s.type === "StairTread")).toBe(false);
      expect([...draft.groups.values()].some((g) => g.type === "Room")).toBe(false);
      for (const lod of [1, 2]) expect(stock(build(unfinished, lod))).toEqual(deck);
    }
  }
});

it("keeps setback bearings valid and never publishes phantom atrium or furniture", () => {
  const p = decodeApartment({
    unfinished: 0.35,
    floors: 7,
    twist: 22,
    taper: 0.23,
    footprint: "oval",
    driftX: 1.4,
    interior: true,
  });
  const { d, bearings, entries } = block(p, 41, 0);
  expect(entries).toHaveLength(0);
  expect(bearings.length).toBeGreaterThan(10);
  expect(bearings.every((b) => b.size.every((n) => n > 0))).toBe(true);
  expect(d.shapes.some((s) => s.type === "Handrail")).toBe(true);
  expect(d.shapes.some((s) => s.type === "ElevatorShaft")).toBe(false);
});

it.each(["houses", "apartments"])(
  "exposes the %s control to Models and builds inspected LODs",
  async (id) => {
    const card = cards.find((c) => c.id === id);
    if (!card) throw Error("Missing native gallery card");
    expect(card.fields.find((f) => f.key === "unfinished")).toMatchObject({
      kind: "range",
      min: 0,
      max: 1,
    });
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build({
        ...card.presets[0]?.values,
        unfinished: 0.32,
        lod,
        interior: true,
        cutaway: 1,
      });
      expect(model.facts).toMatchObject({ Rooms: 0, Section: "Structural shell" });
      expect(model.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
      expect(model.meshes.length).toBeGreaterThan(0);
    }
  },
);
