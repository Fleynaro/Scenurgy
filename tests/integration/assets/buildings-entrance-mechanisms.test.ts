import { expect, it } from "vitest";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import gallery from "../../../asset-packs/buildings/gallery";
import { axisHit } from "./starship-probes";

function card(id: string) {
  const out = gallery.find((v) => v.id === id);
  if (!out) throw Error("Missing building");
  return out;
}

/** Assign the same pose to actual triangle ranges as the view renderer. */
function draws(model: GalleryModel, poses: readonly MechanismPose[]) {
  const index = new Map(poses.map((p) => [p.part, p]));
  return model.meshes.flatMap((m) =>
    (m.surfaces ?? []).map((s) => {
      const pose = index.get(s.part);
      if (!pose) return { part: s.part, appearance: m.material, mesh: m, range: s };
      const positions = m.positions.slice();
      for (const slot of new Set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount))) {
        const at = slot * 3;
        const v = applyPose(
          [m.positions[at] ?? NaN, m.positions[at + 1] ?? NaN, m.positions[at + 2] ?? NaN],
          { position: pose.translation, rotation: pose.rotation },
        );
        positions.set(v, at);
      }
      return { part: s.part, appearance: m.material, mesh: { ...m, positions }, range: s };
    }),
  );
}

it.each(["near", "mid", "far"] as const)(
  "closes and opens the actual house doorway at %s",
  async (lod) => {
    const b = card("houses");
    const p = {
      ...b.presets[0]?.values,
      lod,
      cutaway: 0,
      interior: true,
      floors: 1,
      annex: "none",
    };
    const house = await b.build(p);
    const manifest = house.mechanisms;
    const door = manifest?.controls[0];
    if (!door || !manifest) throw Error("Missing house entrance");
    expect(door.initial).toBe(1);
    expect(
      door.outputs.every(
        ({ part }) =>
          part === "front.f0.door.leaf" ||
          (part.startsWith("front.f0.door.leaf.") &&
            !part.endsWith(".upper") &&
            !part.endsWith(".lower")),
      ),
    ).toBe(true);
    const state = createMechanismState(manifest);
    const front = String(door.outputs[0]?.part);
    expect(axisHit(draws(house, state.poses(0)), 0.17, 1.54, 2, 1)?.part).not.toBe(front);
    state.setTarget(door, 0, 0);
    expect(axisHit(draws(house, state.poses(64)), 0.17, 1.54, 2, 1)?.part.startsWith(front)).toBe(
      true,
    );
    state.setTarget(door, 1, 70);
    expect(axisHit(draws(house, state.poses(134)), 0.17, 1.54, 2, 1)?.part).not.toBe(front);
  },
  18000,
);

it.each(["near", "mid", "far"] as const)(
  "operates only the selected loading bay at %s",
  async (lod) => {
    const b = card("industrial");
    const p = {
      ...b.presets[0]?.values,
      lod,
      cutaway: 0,
      gates: 3,
      gateSystem: "folding",
      gateWidth: 2.4,
      openGates: 0,
      bodies: 1,
      floors: 1,
      docks: 0,
    };
    const model = await b.build(p);
    const manifest = model.mechanisms;
    if (!manifest) throw Error("No rigid loading bays");
    const side = manifest.controls.find((c) => c.initial === 0);
    if (!side) throw Error("No side gate fixture");
    expect(manifest.controls.length).toBeGreaterThan(1);
    const h = side.outputs.filter(
      (m) => m.kind === "hinge" && (m.part.endsWith(".left") || m.part.endsWith(".right")),
    );
    expect(h).toHaveLength(2);
    const x = h.reduce((n, m) => n + (m.kind === "hinge" ? m.pivot[0] : 0), 0) / 2 + 0.17;
    const state = createMechanismState(manifest);
    const owners = new Set(side.outputs.map(({ part }) => part));
    expect(owners.has(axisHit(draws(model, state.poses(0)), x, 0.71, 2, 1)?.part ?? "")).toBe(true);
    state.setTarget(side, 1, 0);
    expect(owners.has(axisHit(draws(model, state.poses(64)), x, 0.71, 2, 1)?.part ?? "")).toBe(
      false,
    );
    expect(
      state
        .poses(64)
        .filter(({ part }) => !owners.has(part))
        .every(({ translation }) => translation.every((x) => x === 0)),
    ).toBe(true);
  },
  18000,
);
