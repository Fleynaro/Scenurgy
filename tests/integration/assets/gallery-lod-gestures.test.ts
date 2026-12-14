import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import cards from "@scenurgy/rural-stock-pack/gallery";
import { expect, it } from "vitest";
import { sameInstanceDetail } from "../../../apps/client/gallery/interactions/continuity";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import {
  createInteractionPlayer,
  type InteractionContinuation,
} from "../../../apps/client/gallery/interactions/player";
import type { Look } from "../../../apps/client/gallery/wardrobe";

/** @param scene - Babylon retained-draw context. @param lod - Actual provider projection.
 * @param previous - Render-free checkpoint. @param change - Optional incompatible provider edit. */
async function barrow(
  scene: Scene,
  lod: string,
  previous?: InteractionContinuation,
  change?: (c: MechanismControl) => MechanismControl,
) {
  const card = cards.find((c) => c.id === "wheelbarrow");
  if (!card) throw Error("Missing wheelbarrow");
  const raw = await card.build({ ...card.presets[0]?.values, lod });
  const installed = raw.mechanisms?.controls[0];
  if (!installed) throw Error("No loaded tip control");
  const control = change?.(installed) ?? installed;
  const model = bindMechanisms({ ...raw, mechanisms: { schemaVersion: 1, controls: [control] } });
  const draws = model.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
  const player = createInteractionPlayer(model.mechanisms, draws, () => {}, previous);
  function matrix(name: string) {
    const source = draws.find(({ source: s }) =>
      s.surfaces?.length ? s.surfaces.some((p) => p.part === name) : s.part === name,
    );
    if (!source) throw Error("Missing owner " + name);
    return source.mesh.computeWorldMatrix(true).asArray();
  }
  return { player, control, matrix };
}

it("keeps a real stroke and a stopped pose through near → mid → near fastener culling", async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const near = await barrow(scene, "near");
    near.player.target(near.control, 1);
    near.player.advance(0.45);
    const first = near.player.checkpoint();
    near.player.dispose();
    const mid = await barrow(scene, "mid", first);
    expect(near.control.outputs.length - mid.control.outputs.length).toBe(2);
    expect(first.owners.has("left.bolt.0")).toBe(true);
    expect(mid.player.read(mid.control)).toEqual({ current: 0.25, target: 1, moving: true });
    expect(mid.matrix("tray.floor.0")).toEqual(near.matrix("tray.floor.0"));
    mid.player.advance(0.45);
    mid.player.target(mid.control);
    const held = mid.player.checkpoint();
    expect(held.owners.has("left.bolt.0")).toBe(false);
    mid.player.dispose();
    const back = await barrow(scene, "near", held);
    expect(back.player.read(back.control)).toEqual({ current: 0.5, target: 0.5, moving: false });
    expect(back.matrix("tray.floor.0")).toEqual(mid.matrix("tray.floor.0"));
    expect(back.matrix("tray.floor.0")).not.toEqual(back.matrix("frame.axle.0"));
    for (const bolt of ["left.bolt.0", "right.bolt.0"]) {
      expect(back.matrix(bolt)).toEqual(back.matrix("tray.floor.0"));
    }
    back.player.initial();
    back.player.advance(3);
    expect(back.player.atRest()).toBe(true);
    expect(back.matrix("right.bolt.0")).toEqual(back.matrix("frame.axle.0"));
  } finally {
    engine.dispose();
  }
});

it("drops motion on a changed joint, timing, address, stop, static member or absent control", async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const near = await barrow(scene, "near");
    near.player.target(near.control, 1);
    near.player.advance(0.45);
    const first = near.player.checkpoint();
    const edits: ((c: MechanismControl) => MechanismControl)[] = [
      (c) => ({
        ...c,
        outputs: c.outputs.map((o) =>
          o.kind === "hinge" && o.part === "tray.floor.0" ? { ...o, pivot: [0, 0, 0] } : o,
        ),
      }),
      (c) => ({ ...c, outputs: c.outputs.map((o) => ({ ...o, phase: [0, 0.8] })) }),
      (c) => ({ ...c, path: ["other"] }),
      (c) => ({
        ...c,
        stops: (c.stops ?? []).map((s) => (s.id === "carry" ? { ...s, value: 0.35 } : s)),
      }),
      (c) => ({ ...c, outputs: c.outputs.filter((o) => o.part !== "tray.floor.0") }),
    ];
    for (const change of edits) {
      const mid = await barrow(scene, "mid", first, change);
      expect(mid.player.atRest()).toBe(true);
      expect(mid.matrix("tray.floor.0")).toEqual(mid.matrix("frame.axle.0"));
      expect(mid.player.checkpoint().states.size).toBe(0);
      mid.player.dispose();
    }
    const absent = createInteractionPlayer(undefined, [], () => {}, first);
    const rebuilt = await barrow(scene, "near", absent.checkpoint());
    expect(rebuilt.player.atRest()).toBe(true);
    expect(rebuilt.matrix("left.bolt.0")).toEqual(rebuilt.matrix("frame.axle.0"));
  } finally {
    engine.dispose();
  }
});

it("requires the exact resident and detail-field edit, not a near-identical preset, file or rebuild", () => {
  const old: Look = { key: "dealer/car", values: { seed: 1, lod: "near", wheel: 5 }, outfit: [] };
  const next: Look = { ...old, values: { ...old.values, lod: "mid" } };
  const edits = { resident: old, field: "lod", values: next.values };
  expect(sameInstanceDetail(old, { ...next }, edits)).toBe(true);
  expect(sameInstanceDetail(old, next)).toBe(false);
  expect(sameInstanceDetail({ ...old }, next, edits)).toBe(false);
  expect(sameInstanceDetail(old, { ...next, values: { ...next.values } }, edits)).toBe(false);
  expect(sameInstanceDetail(old, { ...next, key: "rooms/a" }, edits)).toBe(false);
  expect(sameInstanceDetail(old, { ...next, outfit: [] }, edits)).toBe(false);
  for (const values of [old.values, { ...next.values, seed: 2 }, { lod: "mid", seed: 1 }]) {
    expect(sameInstanceDetail(old, { ...next, values }, { resident: old, field: "lod", values })).toBe(false);
  }
});

it("accepts an explicitly declared numeric representation without treating material detail as LOD", () => {
  const old: Look = { key: "nature/tree", values: { detail: 0, seed: 12 }, outfit: [] };
  const next: Look = { ...old, values: { ...old.values, detail: 3 } };
  const edit = { resident: old, field: "detail", values: next.values };
  expect(sameInstanceDetail(old, next, edit)).toBe(true);
  expect(sameInstanceDetail(old, next, { ...edit, field: "lod" })).toBe(false);
  const wrong = { ...next, values: { detail: 3, seed: 13 } };
  expect(sameInstanceDetail(old, wrong, { ...edit, values: wrong.values })).toBe(false);
});
