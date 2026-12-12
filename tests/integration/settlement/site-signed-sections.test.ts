import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { buildSiteGeometry, sitePartAtFace, solveSite } from "@scenurgy/settlement-pack";
import { describe, expect, it, vi } from "vitest";
import { signedSections } from "../../../apps/client/rendering/site/signed-sections";

/** @param wet - Include a shoreline and its subdivided exterior.
 * @param pitch - Metres per survey cell.
 * @returns The real batched draw, including first, middle and last exterior runs. */
function earth(wet: boolean, pitch: number) {
  const style = { period: 0.5, hue: 55, richness: 0.4 };
  const result = solveSite({
    size: 15,
    cellSize: pitch,
    seed: wet ? 501 : 909,
    style,
    items: [
      {
        id: "stand",
        form: "lamp",
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        style,
      },
    ],
    links: [],
    samples: [],
    vegetation: 0.1,
    relief: wet ? 1 : 0,
    lakes: 0,
    rivers: wet ? 1 : 0,
  });
  if (result.kind !== "Witness") throw Error("No survey");
  const draw = buildSiteGeometry(result.plan, wet ? "near" : "far").batches.find(
    (b) => b.material === "earth",
  );
  if (!draw) throw Error("Missing earth");
  expect(draw.parts.some((p) => p.part === "bank")).toBe(wet);
  return draw;
}

describe("display of the stationary survey inside a signed neighbourhood", () => {
  it.each([
    [false, 1.5],
    [true, 3.25],
  ] as const)(
    "switches the exposed section alone, keeping actual vertical ray face IDs (shore=%s, pitch=%s)",
    (wet, pitch) => {
      const batch = earth(wet, pitch);
      const before = batch.indices.slice();
      const engine = new NullEngine();
      const scene = new Scene(engine);
      try {
        scene.useRightHandedSystem = true;
        const mesh = new Mesh("survey", scene);
        mesh.material = new PBRMaterial("soil", scene);
        const data = new VertexData();
        data.positions = batch.positions;
        data.indices = batch.indices;
        data.applyToMesh(mesh);
        mesh.computeWorldMatrix(true);
        const update = signedSections(mesh, batch);
        if (!update) throw Error("No exterior");
        const writes = vi.spyOn(mesh, "setIndices");
        const lateral = new Ray(
          new Vector3(-8 * pitch, -0.21 * pitch, 0.41 * pitch),
          Vector3.Right(),
          pitch,
        );
        // These probes straddle the river without assuming a path or even
        // an earth triangle where a worker emitted open water. A false hit
        // on either side of the transition is a regression too.
        const probes = Array.from({ length: 15 * 15 }, (_, i) => {
          const x = (i % 15) - 7 + 0.15;
          const z = Math.floor(i / 15) - 7 + 0.32;
          return new Ray(new Vector3(x * pitch, 10, z * pitch), Vector3.Down(), 15);
        });
        const faces = () => probes.map((ray) => mesh.intersects(ray).faceId);
        const section = mesh.intersects(lateral);
        expect(sitePartAtFace(batch, section.faceId)?.part).toBe("geologic-section");
        const ground = faces();
        expect(ground.some((i) => i >= 0)).toBe(true);
        expect(ground.some((i) => i < 0)).toBe(wet);
        update(false);
        expect(writes).not.toHaveBeenCalled();
        update(true);
        const joined = mesh.getIndices();
        if (!joined) throw Error("No display");
        expect(joined.length).toBe(before.length);
        expect(mesh.intersects(lateral).hit).toBe(false);
        expect(faces()).toEqual(ground);
        for (const run of batch.parts) {
          for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i++) {
            if (joined[i] !== (run.part === "geologic-section" ? 0 : before[i]))
              throw Error("Unrelated face changed or retained section visible");
          }
        }
        for (let i = 0; i < 120; i++) update(true);
        expect(writes).toHaveBeenCalledTimes(1);
        expect(mesh.getIndices()).toBe(joined);
        expect(batch.indices).toEqual(before);
        update(false);
        expect(writes).toHaveBeenCalledTimes(2);
        expect(mesh.getIndices()).toBe(batch.indices);
        expect(mesh.intersects(lateral).faceId).toBe(section.faceId);
        expect(faces()).toEqual(ground);
      } finally {
        scene.dispose();
        engine.dispose();
      }
    },
  );

  it("never claims an unrelated material or a same-named part on placed stock", () => {
    const batch = earth(false, 2);
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const mesh = new Mesh("other provider", scene);
      const sameName = batch.parts.map((p) => ({ ...p, owner: "museum" }));
      expect(signedSections(mesh, { ...batch, material: "stone" })).toBeUndefined();
      expect(signedSections(mesh, { ...batch, parts: sameName })).toBeUndefined();
      // A 32-bit index page may contain both stock and a genuine cut.
      const part = batch.parts.find((p) => p.part === "geologic-section");
      if (!part) throw Error("No cut");
      const wide = {
        ...batch,
        indices: Uint32Array.from(batch.indices),
        parts: batch.parts.map((p) => (p === part ? { ...p, owner: "museum" } : p)),
      };
      const update = signedSections(mesh, wide);
      if (!update) throw Error("No landscape");
      mesh.setIndices(wide.indices);
      update(true);
      const display = mesh.getIndices();
      expect(display).toBeInstanceOf(Uint32Array);
      const i = 3 * part.firstFace + 2;
      expect(display?.[i]).toBeGreaterThan(0);
      expect(display?.[i]).toBe(wide.indices[i]);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
