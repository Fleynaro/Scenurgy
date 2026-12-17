import { expect, it } from "vitest";
import type { GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import cards from "@scenurgy/public-space-pack/gallery";
import { fixtures } from "@scenurgy/public-space-pack";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { retainedMember } from "./retained-pose-survey";

const foundCard = cards.find((c) => c.id === "carousel");
if (!foundCard) throw Error("Unregistered carousel");
const card = foundCard;
const levels = ["near", "mid", "far"];
const tight = {
  stations: 10, coaches: 0, radius: 4.4, setback: 0.98, bays: 16, stroke: 0.35,
  headroom: 2.75, aisle: 2.05, deck: 0.28, steps: 3,
};
/** @param edits - Non-preset fields for the real provider. */
async function load(edits: GalleryValues) {
  return await card.build({ ...card.presets[0]?.values, ...edits });
}

type Points = ReturnType<typeof retainedMember>;
/** @param points - Actual retained vertices. @param j - Axis in game metres. */
function span(points: Points, j: 0 | 1 | 2) {
  const a = points.map((v) => v[j]);
  const min = Math.min(...a), max = Math.max(...a);
  return { min, max, centre: (min + max) / 2 };
}

it("keeps the crown fixed, follows the actual sliding poles and returns all figures to boarding", async () => {
  for (const lod of levels) {
    const m = bindMechanisms(await load({ ...tight, lod }));
    const mechanics = m.mechanisms, turn = mechanics?.controls[0];
    if (!mechanics || !turn || mechanics.controls.length !== 1) throw Error("Missing joint");
    const state = createMechanismState(mechanics), before = retainedMember(m, "roof.canvas");
    const step = retainedMember(m, "base.step.2"), floor = retainedMember(m, "table.floor");
    expect(span(step, 1).max).toBeLessThan(span(floor, 1).min);
    expect(span(retainedMember(m, "base.drum"), 1).min).toBeCloseTo(0);
    const low = span(retainedMember(m, "mount0.slide"), 1).min;
    state.setTarget(turn, 1, 0);
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = state.poses(phase * turn.durationTicks);
      expect(retainedMember(m, "roof.canvas", pose)).toEqual(before);
      expect(retainedMember(m, "base.step.2", pose)).toEqual(step);
      for (let i = 0; i < tight.stations; i++) {
        const key = "mount" + i, shaft = "table.station." + i;
        const post = retainedMember(m, shaft + ".guide", pose);
        const runner = retainedMember(m, key + ".slide", pose);
        const saddle = retainedMember(m, key + ".saddle", pose);
        const angle = Math.PI / 2 + 2 * Math.PI * (phase + i / tight.stations);
        const r = tight.radius - tight.setback;
        const progress = 1 - Math.abs(2 * phase - 1);
        expect(span(post, 0).centre).toBeCloseTo(r * Math.cos(angle), 4);
        expect(span(post, 2).centre).toBeCloseTo(r * Math.sin(angle), 4);
        for (const j of [0, 2] as const)
          expect(span(runner, j).centre).toBeCloseTo(span(post, j).centre, 4);
        expect(span(runner, 1).min).toBeCloseTo(low + tight.stroke * (i % 2 ? 1 - progress : progress), 4);
        expect(span(runner, 1).max).toBeGreaterThan(span(saddle, 1).max);
        expect(span(post, 1).min).toBeLessThan(span(floor, 1).max);
        expect(span(post, 1).max).toBeGreaterThan(
          span(retainedMember(m, shaft + ".arm", pose), 1).min,
        );
        const hoof = retainedMember(m, key + ".1.rear.hoof", pose);
        expect(span(hoof, 1).min).toBeGreaterThan(tight.deck);
      }
    }
  }
}, 30000);

it("fits every indexed moving vertex in its own station wedge with no squeezing of the stair", async () => {
  for (const lod of levels) {
    for (const coaches of [0, 3]) {
      const m = await load({ ...tight, coaches, lod, flying: !coaches });
      let gap = Infinity, ceiling = -Infinity, rim = 0, deckGap = Infinity;
      const covered = new Set<number>(), carriages = new Set<number>();
      for (const mesh of m.meshes) for (const s of mesh.surfaces ?? []) {
        const found = /^mount(\d+)\./u.exec(s.part);
        if (!found) continue;
        const i = Number(found[1]), a = 2 * Math.PI * i / tight.stations + Math.PI / 2;
        const x = Math.cos(a), z = Math.sin(a);
        covered.add(i);
        if (s.part.endsWith(".box")) carriages.add(i);
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; ++j) {
          const k = Number(mesh.indices[j]) * 3;
          const u = Number(mesh.positions[k]), y = Number(mesh.positions[k+1]), v = Number(mesh.positions[k+2]);
          // Positive distance to the bisectors is a swept separation proof
          // for ALL table azimuths: lift is vertical and the same rigid
          // azimuth is applied to each neighbouring mount.
          const radial = u * x + v * z, along = v * x - u * z;
          gap = Math.min(gap, radial * Math.sin(Math.PI / tight.stations)
            - Math.abs(along) * Math.cos(Math.PI / tight.stations));
          rim = Math.max(rim, Math.hypot(u, v));
          ceiling = Math.max(ceiling, y + tight.stroke);
          if (coaches === 0) deckGap = Math.min(deckGap, y - tight.deck - (i % 2) * tight.stroke);
        }
      }
      expect(covered.size).toBe(tight.stations);
      expect(carriages.size).toBe(coaches);
      expect(gap).toBeGreaterThan(0.055);
      expect(rim).toBeLessThan(tight.radius * Math.cos(Math.PI / 16) - 0.13);
      expect(ceiling).toBeLessThan(tight.headroom + tight.deck - 0.2);
      if (!coaches) expect(deckGap).toBeGreaterThan(0.012);
    }
  }
});

it("keeps separate station bodies, a real fixed lamp bank, and measured all-tier limits", async () => {
  const samples = [...card.presets.map((p) => p.values), tight];
  expect(samples).toHaveLength(5);
  for (const sample of samples) {
    let budget = 50001;
    for (const lod of levels) {
      const m = await load({ ...sample, lod });
      const cost = m.meshes.reduce((n, b) => n + b.indices.length / 3, 0);
      expect(cost).toBeGreaterThan(0);
      expect(cost).toBeLessThan(budget);
      budget = cost;
      expect(m.meshes.length).toBeLessThanOrEqual(8);
      expect(m.meshes.every((b) => b.positions.every(Number.isFinite))).toBe(true);
      const lit = lod !== "far" && ("lamps" in sample ? sample.lamps : true);
      expect(Boolean(m.lightControls?.length)).toBe(lit);
    }
  }
  for (const values of [{ stations: 11 }, { coaches: 4 }, { radius: 4.3 }, { stroke: NaN }]) {
    let failed = false;
    try { await load(values); } catch { failed = true; }
    expect(failed).toBe(true);
  }
}, 30000);

it("retains measured native support contacts, a dry landing datum and unlifted coach seats", async () => {
  const item = fixtures.find((f) => f.id === "carousel");
  if (!item) throw Error("No fixture");
  const p = { ...tight, coaches: 3, jumpers: false };
  const mid = item.native.buildNative(p, 1), far = item.native.buildNative(p, 2);
  expect(mid.construction.supports).toEqual(far.construction.supports);
  expect(mid.construction.supports).toHaveLength(5);
  expect(mid.construction.supports.every((a) => a.pose.position[1] === 0)).toBe(true);
  const entry = mid.construction.attachments.find((t) => t.id === "datum.entry");
  if (!entry) throw Error("No stable threshold");
  for (const lod of levels) {
    const m = bindMechanisms(await load({ ...p, lod }));
    expect(span(retainedMember(m, "base.step.0"), 2).max).toBeCloseTo(entry.pose.position[2], 4);
    if (lod !== "far") {
      const strip = retainedMember(m, "base.step.0.edge");
      const tread = retainedMember(m, "base.step.0");
      expect(span(strip, 2).max).toBeLessThan(entry.pose.position[2]);
      expect(span(strip, 1).min).toBeLessThan(span(tread, 1).max);
      expect(span(strip, 1).max).toBeGreaterThan(span(tread, 1).max);
    }
    const manifest = m.mechanisms, control = manifest?.controls[0];
    if (!manifest || !control) throw Error("No carousel");
    expect(control.outputs.every((o) => o.kind === "hinge")).toBe(true);
    const state = createMechanismState(manifest);
    state.setTarget(control, 1, 0);
    const pos = state.poses(control.durationTicks / 2);
    const riders = retainedMember(m, "mount0.bench");
    const after = retainedMember(m, "mount0.bench", pos);
    expect(span(after, 1).min).toBeCloseTo(span(riders, 1).min, 4);
    expect(span(after, 2).centre).toBeCloseTo(-span(riders, 2).centre, 4);
    expect(span(retainedMember(m, "mount0.box", pos), 1).min).toBeLessThan(p.deck);
  }
});
