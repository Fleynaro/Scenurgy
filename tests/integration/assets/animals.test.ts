import { test, expect } from "vitest";
import gallery from "@scenurgy/animals-pack/gallery";
import { animalMotions } from "@scenurgy/animations-pack/animals";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";
test("materializes a skinned Shepherd with ordinary Gallery verification", async () => {
  const card = gallery.find((c) => c.id === "dog");
  if (!card) throw Error("Missing dog");
  for (const p of card.presets) checkedValues(card, p.values);
  const counts = [];
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build(checkedValues(card, { ...card.presets[0]?.values, lod }));
    const rig = model.rig;
    if (!rig) throw Error("Missing skin");
    const motion = animalMotions.find((m) => m.supportsRig(rig));
    if (!motion) throw Error("No compatible solver");
    expect(model.meshes.every((m) => m.skin)).toBe(true);
    counts.push(model.meshes.reduce((n, m) => n + m.indices.length / 3, 0));
    for (const p of motion.presets) {
      const a = motion.compile(rig, p.request);
      const b = a.sample(0.33);
      a.sample(0.9);
      expect(a.sample(0.33)).toEqual(b);
    }
  }
  expect(counts).toEqual([...counts].sort((a, b) => b - a));
  expect(new Set(counts).size).toBe(3);
});
// Enumerate real paired skin and semantic output, not expected token counts.
for (const card of gallery) {
  test(
    card.name + " presets: real decreasing LOD, expression coverage and stable palette",
    async () => {
      const peaks = [0, 0, 0];
      for (const preset of card.presets) {
        let prior = Infinity,
          signature: string | undefined;
        for (const [level, lod] of ["near", "mid", "far"].entries()) {
          const model = await card.build(checkedValues(card, { ...preset.values, lod }));
          const cost = measure(model);
          peaks[level] = Math.max(peaks[level] ?? 0, cost.triangles);
          expect(cost.triangles, preset.name).toBeLessThan(prior);
          prior = cost.triangles;
          const rig = model.rig;
          if (!rig) throw Error("Missing rig: " + card.id);
          expect(animalMotions.filter((m) => m.supportsRig(rig))).toHaveLength(1);
          const current = JSON.stringify(rig.joints);
          if (signature) expect(current).toBe(signature);
          signature = current;
          expect(model.meshes.every((m) => m.skin && m.material)).toBe(true);
          const channels = new Set(
            model.meshes.flatMap((m) => m.skin?.morphs.map((s) => s.channel) ?? []),
          );
          for (const id of rig.channels)
            expect(channels.has(id), preset.name + ":" + id).toBe(true);
        }
      }
      expect(peaks[0]).toBeLessThanOrEqual(50000);
    },
    30000,
  );
}
test("unseen working dog, independent surfaces, seed and direct constraints", async () => {
  const card = gallery.find((c) => c.id === "dog");
  if (!card) throw Error("Missing dog");
  const v = {
    ...card.presets[0]?.values,
    seed: 2789,
    height: 0.41,
    ears: "rose",
    pattern: "wolf",
    tailCurl: 0.73,
    coat: true,
    collar: true,
  };
  expect(() => checkedValues(card, { ...v, saddle: true })).toThrow();
  const model = await card.build(v),
    repeat = await card.build(v);
  const ids = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(ids).toEqual(
    expect.arrayContaining(["coat", "collar", "leftForeFoot.toe2", "rightHindFoot.claw1"]),
  );
  expect(ids).not.toContain("harness0");
  expect(model.meshes[0]?.colors?.every((c, i) => repeat.meshes[0]?.colors?.[i] === c)).toBe(true);
  const rig = model.rig;
  if (!rig) throw Error("Missing rig");
  const solver = animalMotions.find((m) => m.supportsRig(rig)),
    walk = solver?.presets.find((p) => p.id === "walk");
  if (!solver || !walk) throw Error("No walk");
  const program = solver.compile(rig, walk.request);
  for (let i = 0; i <= 20; i++) {
    const pose = program.sample(i / 10);
    expect(pose.support.length).toBeGreaterThanOrEqual(2);
    expect(pose.diagnostics).toEqual([]);
  }
});

// A species name is not a motion capability. Build each actual skinned rig
// once and seek every editable score out of order, including non-looping
// scores not used for the inspector's three short clips.
for (const card of gallery)
  test(
    card.name + " motion FK, layer admission, loops and deterministic random access",
    async () => {
      const m = await card.build(checkedValues(card, { ...card.presets[0]?.values, lod: "mid" })),
        rig = m.rig;
      if (!rig) throw Error("Missing rig");
      const solver = animalMotions.find((s) => s.supportsRig(rig));
      if (!solver) throw Error("No matching solver");
      for (const [index, p] of solver.presets.entries()) {
        const score = solver.compile(rig, p.request);
        const frame = score.sample(0.37 * p.request.duration);
        score.sample(p.request.duration);
        expect(score.sample(0.37 * p.request.duration)).toEqual(frame);
        let maxError = 0,
          displacement = 0;
        const start = score.sample(0),
          end = score.sample(p.request.duration);
        for (let f = 0; f <= 10; f++) {
          const pose = score.sample((f * p.request.duration) / 10);
          for (const [i, j] of rig.joints.entries()) {
            const a = pose.positions[i],
              b = pose.positions[j.parent],
              ref = rig.joints[j.parent]?.at,
              q = pose.rotations[i],
              initial = start.rotations[i];
            if (!a || !q || !initial) throw Error("Incomplete pose");
            maxError = Math.max(maxError, Math.abs(1 - Math.hypot(...q)));
            displacement = Math.max(
              displacement,
              ...q.map((v, k) => Math.abs(v - (initial[k] ?? 0))),
            );
            if (b && ref) {
              const distance = (x: typeof a, y: typeof b) =>
                Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
              maxError = Math.max(maxError, Math.abs(distance(a, b) - distance(j.at, ref)));
            }
          }
          if (p.id === "walk") expect(pose.support.length).toBeGreaterThanOrEqual(1);
          if (p.id === "flap") expect(pose.support).toHaveLength(0);
        }
        expect(maxError, p.id).toBeLessThan(1e-5);
        expect(displacement, p.id).toBeGreaterThan(0.001);
        if (index < 3) {
          expect(
            end.positions
              .flat()
              .every((n, i) => Math.abs(n - (start.positions.flat()[i] ?? 0)) < 1e-6),
            p.id,
          ).toBe(true);
        }
        expect(() =>
          solver.compile(rig, {
            ...p.request,
            tracks: [{ id: "bad", kind: "face", channels: { notAChannel: 0.3 } }],
          }),
        ).toThrow();
      }
    },
  );

import { skinEnvelope, motionBounds } from "../../../apps/client/gallery/rendering/motion-bounds";
import { measureModel } from "../../../apps/client/gallery/rendering/bounds";
// At bind, the measured indexed skin has to fit even when the final
// articulation is far from the painted extremity. Solve a neutral request
// instead of asserting on a particular implementation of the box corners.
for (const card of gallery)
  test(card.name + " extended skin remains inside the motion survey", async () => {
    const m = await card.build(checkedValues(card, { ...card.presets[0]?.values, lod: "mid" })),
      rig = m.rig;
    if (!rig) throw Error("Missing rig");
    const solver = animalMotions.find((s) => s.supportsRig(rig));
    if (!solver) throw Error("No matching solver");
    const frame = solver
      .compile(rig, {
        version: 1,
        seed: 1,
        duration: 1,
        tracks: [{ id: "neutral", kind: "root", move: [0, 0, 0] }],
      })
      .sample(0);
    const box = measureModel(m),
      env = skinEnvelope(
        rig,
        m.meshes.map((source) => ({ source })),
      ),
      fitted = motionBounds([frame], [], box.size[1], env);
    const root = frame.positions[0];
    if (!root) throw Error("Missing root");
    for (const i of [0, 1, 2] as const) {
      const offset = i === 1 ? 0 : root[i],
        error = Math.abs(box.center[i] - offset - fitted.center[i]);
      expect(error + box.size[i] * 0.5).toBeLessThanOrEqual(fitted.size[i] * 0.5 + 1e-6);
    }
  });
