import { expect, it } from "vitest";
import { canonicalHash } from "@scenurgy/contracts";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { publicSpace } from "@scenurgy/public-space-pack";
import cards from "@scenurgy/public-space-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { retainedMember } from "./retained-pose-survey";

/** @param id - Actual Models card. @param edits - Explicit, non-preset geometry. */
async function render(id: string, edits: GalleryValues) {
  const card = cards.find((c) => c.id === id);
  if (!card) throw Error("Missing installed card " + id);
  return await card.build({ ...card.presets[0]?.values, ...edits });
}

type Survey = ReturnType<typeof retainedMember>;
/** @param points - Retained triangle vertices. @param index - Axis to survey. */
function span(points: Survey, index: 0 | 1 | 2) {
  const values = points.map((v) => v[index]);
  const min = Math.min(...values), max = Math.max(...values);
  return { min, max, center: (min + max) / 2, size: max - min };
}

/** @param source - Model before the actual render partition. */
function controlled(source: GalleryModel) {
  const model = bindMechanisms(source);
  const manifest = model.mechanisms, control = manifest?.controls[0];
  if (!manifest || !control || manifest.controls.length !== 1) throw Error("Expected one drive");
  const state = createMechanismState(manifest);
  let tick = 0;
  return {
    model,
    frame(value: number) {
      state.setTarget(control, value, tick);
      tick += control.durationTicks;
      return state.poses(tick);
    },
  };
}

it("retains the earlier fixture inventories, symbols and exact operation order", async () => {
  const ids = [
    "fountain", "memorial", "pergola", "street-clock", "swing", "climbing-frame",
    "sports-goal", "basketball-hoop", "statue", "observation-wheel", "ride-entry", "carousel", "sandpit", "play-slide", "bumper-cars",
  ];
  const editions = [...publicSpace.retained, publicSpace.current];
  expect(editions.map((e) => e.manifest.version)).toEqual(["1.0.0", "1.1.0", "1.2.0", "1.3.0", "1.4.0", "1.5.0"]);
  for (const [i, { manifest, link }] of editions.entries()) {
    const digest = await canonicalHash(manifest);
    const supply = link({ namespace: manifest.namespace, version: manifest.version, digest });
    expect(supply.map((p) => p.id)).toEqual(ids.slice(0, [8, 9, 11, 12, 14, 15][i]).map((id) => "public-space:make." + id));
    expect(manifest.symbols.some((s) => s.id === "public-space:part.gondola")).toBe(i >= 2);
    expect(manifest.symbols.some((s) => s.id === "public-space:part.saddle")).toBe(i >= 3);
    expect(manifest.symbols.some((s) => s.id === "public-space:finish.sand")).toBe(i >= 4);
    expect(manifest.symbols.some((s) => s.id === "public-space:part.cloak")).toBe(i !== 0);
    expect(manifest.symbols.some((s) => s.id === "public-space:part.bumper")).toBe(i === 5);
  }
});

it("keeps every wheel example and the tightest extra cabin set in budget at three real LODs", async () => {
  const samples = [
    ...(cards.find((c) => c.id === "observation-wheel")?.presets.map((p) => p.values) ?? []),
    { cabins: 16, radius: 12.5, mullions: 10, tube: 0.138, web: 1.18, height: 2.34,
      drop: 0.65, gauge: 1.6, width: 2.32, deck: 0.28 },
  ];
  expect(samples).toHaveLength(5);
  for (const sample of samples) {
    let previous = 50001;
    for (const lod of ["near", "mid", "far"]) {
      const m = await render("observation-wheel", { ...sample, lod });
      const total = m.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
      expect(total).toBeLessThan(previous);
      expect(total).toBeGreaterThan(0);
      expect(m.meshes.length).toBeLessThanOrEqual(8);
      expect(m.meshes.every((mesh) => mesh.positions.every(Number.isFinite))).toBe(true);
      previous = total;
    }
  }
}, 30000);

it("orbits every real axle, keeps cabins upright, and leaves foundations and landing clear", async () => {
  const radius = 12.5, cabins = 16, height = 2.34, drop = 0.65, deck = 0.28, gauge = 1.6;
  for (const lod of ["near", "mid", "far"]) {
    const { model, frame } = controlled(await render("observation-wheel", {
      lod, radius, cabins, height, drop, deck, gauge, width: 2.32, mullions: 10, tube: 0.138,
    }));
    const fixed = retainedMember(model, "frame.1.side.1.plinth");
    expect(span(fixed, 1).min).toBeCloseTo(0, 5);
    const gap = 2 * radius * Math.sin(Math.PI / cabins);
    for (const step of [0.25, 0.5, 1, 0]) {
      const posed = frame(step);
      expect(retainedMember(model, "frame.1.side.1.plinth", posed)).toEqual(fixed);
      for (let i = 0; i < cabins; i++) {
        const a = (step + i / cabins) * 2 * Math.PI;
        const x = radius * Math.sin(a), y = radius + height + deck + drop - radius * Math.cos(a);
        const k = "car" + String(i), station = "rotor.station." + String(i);
        const pin = retainedMember(model, station + ".pin", posed);
        const shell = retainedMember(model, k + ".lower", posed);
        const roof = retainedMember(model, k + ".crown", posed);
        const hanger = retainedMember(model, k + ".1.fork", posed);
        const rim = retainedMember(model, station + ".1.rimA", posed);
        expect(span(pin, 0).center).toBeCloseTo(x, 4);
        expect(span(pin, 1).center).toBeCloseTo(y, 4);
        expect(span(shell, 0).center).toBeCloseTo(x, 4);
        expect(span(roof, 0).center).toBeCloseTo(x, 4);
        expect(span(roof, 1).max).toBeCloseTo(y - drop, 4);
        expect(span(shell, 1).min).toBeCloseTo(y - drop - height - 0.15, 4);
        expect(span(hanger, 1).max).toBeGreaterThan(span(pin, 1).min);
        expect(span(hanger, 1).min).toBeLessThan(span(roof, 1).max);
        expect(span(roof, 2).max).toBeLessThan(span(rim, 2).min);
        expect(span(pin, 2).max).toBeGreaterThan(span(rim, 2).min);
        // The diagonal of the suspended carriage is a conservative
        // separation certificate independent of its neighbour's phase.
        expect(Math.hypot(span(roof, 0).size, y - span(shell, 1).min)).toBeLessThan(gap);
      }
    }
  }
}, 30000);

it("keeps both mirrored gate arcs off the queue and all three lane ends supported", async () => {
  for (const lod of ["near", "mid", "far"]) {
    for (const mirror of [true, false]) {
      const side = mirror ? -1 : 1, lane = 1.35, deck = 0.55;
      const { model, frame } = controlled(await render("ride-entry", {
        lod, mirror, lane, deck, switchback: true, length: 5.4, depth: 2.25, lower: false,
      }));
      const closed = retainedMember(model, "gate.arm");
      const fixed = retainedMember(model, "stop.pivot");
      const posed = frame(1);
      const open = retainedMember(model, "gate.arm", posed);
      expect(retainedMember(model, "stop.pivot", posed)).toEqual(fixed);
      expect(span(open, 0).center).toBeCloseTo(side * (0.1 - lane / 2), 5);
      expect(span(open, 2).min).toBeGreaterThan(0);
      expect(span(open, 2).size).toBeCloseTo(span(closed, 0).size, 5);
      expect(span(open, 0).size).toBeLessThan(0.15);
      expect(span(retainedMember(model, "deck.slab"), 1).max).toBeCloseTo(deck);
      expect(span(retainedMember(model, "row1.top"), 2).max).toBeLessThan(5.4 - lane);
      expect(span(retainedMember(model, "row2.top"), 2).min).toBeGreaterThan(lane);
      expect(span(retainedMember(model, "stairs.0.block"), 0).center).toBeCloseTo(side * lane * 2);
      expect(span(retainedMember(model, "booth.service"), 1).center).toBeCloseTo(deck + 0.96);
    }
  }
});

it("does not invent the cabin, counter or return rows from bad or omitted controls", async () => {
  let refused = 0;
  for (const patch of [{ cabins: 17 }, { cabins: 12.5 }, { radius: -1 }, { gauge: NaN }]) {
    try { await render("observation-wheel", patch); } catch { refused++; }
  }
  expect(refused).toBe(4);
  const model = await render("ride-entry", { booth: false, switchback: false });
  const parts = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(parts.some((p) => /^(booth|return|row[23])\./u.test(p))).toBe(false);
});
