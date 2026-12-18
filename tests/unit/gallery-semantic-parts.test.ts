import { describe, expect, it } from "vitest";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { deferredGalleryParts, indexGalleryParts } from "../../apps/client/gallery/semantic-parts";
import {
  drawIntervals,
  markPart,
  partBounds,
} from "../../apps/client/gallery/rendering/semantic-highlight";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { nextPartTarget } from "../../apps/client/gallery/interactions/selected-target";

const slot = parseLocalId("surface", "");
const partType = parseSymbol("fixture:DoorHandle", "");
const substance = parseSymbol("fixture:metal", "");

/** Separate the fixture triangles in space so each ray has one possible answer.
 * @returns One coupled GPU mesh with four unrelated face intervals. */
function fixture(): GalleryMesh {
  return {
    part: "coarsePaintBatch",
    material: "matte",
    color: [0.5, 0.5, 0.5],
    positions: Float32Array.from([0, 2, 4, 6].flatMap((x) => [x, 0, 0, x + 1, 0, 0, x, 1, 0])),
    indices: Uint16Array.from({ length: 12 }, (_, i) => i),
    surfaces: [
      { slot, part: "left.handle", firstIndex: 0, indexCount: 3, partType, substance },
      { slot, part: "right.handle", firstIndex: 3, indexCount: 3, partType, substance },
      { slot, part: "left.handle", firstIndex: 6, indexCount: 3, partType, substance },
      { slot, part: "left.handle", firstIndex: 9, indexCount: 3, partType, substance },
    ],
  };
}

describe("exact Gallery surface inspection", () => {
  it("uses the same hit, finish and readable name in the deferred whole-district snapshot",()=>{
    const q=fixture(),a=indexGalleryParts([q]),b=deferredGalleryParts([q]);
    const hit=a.at(0,1)!;expect(b.at(0,1)).toEqual(hit);expect(b.sourceOf(hit)).toBe(q);
    expect(b.byId.get(hit.part)?.label).toBe(a.byId.get(hit.part)?.label);
  });
  it("identifies parted triangles inside one material and joins only the selected owner's ranges", () => {
    const combined = fixture();
    const [first] = combined.surfaces ?? [];
    if (!first) throw Error("Missing test surface");
    const parts = indexGalleryParts([
      combined,
      {
        ...combined,
        material: "trim",
        indices: combined.indices.subarray(0, 3),
        surfaces: [{ ...first, sourcePart: "whole door" }],
      },
    ]);
    expect(parts.at(0, 0)).toEqual({ part: "left.handle", draw: 0, substance });
    expect(parts.at(0, 1)).toEqual({ part: "right.handle", draw: 0, substance });
    expect(parts.sourceOf({part:"left.handle",draw:1})?.material).toBe("trim");
    // On eviction a stale draw index may now be occupied by an unrelated material. Rebind by owner.
    expect(parts.sourceOf({part:"right.handle",draw:1})?.material).toBe("matte");
    expect(parts.sourceOf({part:"unloaded.other",draw:0})).toBeUndefined();
    expect(parts.at(0, 3)?.part).toBe("left.handle");
    expect(parts.at(1, 0)?.part).toBe("left.handle");
    expect([...parts.byId.keys()]).toEqual(["left.handle", "right.handle"]);
    expect(parts.byId.get("left.handle")).toMatchObject({
      triangles: 4,
      label: "Door Handle · Left",
      materials: ["matte", "trim"],
      draws: [
        {
          draw: 0,
          ranges: [
            { firstIndex: 0, indexCount: 3 },
            { firstIndex: 6, indexCount: 6 },
          ],
        },
        { draw: 1, ranges: [{ firstIndex: 0, indexCount: 3 }] },
      ],
    });
  });

  it("does not use the group name for unset, malformed, background or out-of-bounds hits", () => {
    const model = fixture();
    const [first] = model.surfaces ?? [];
    if (!first) throw Error("Missing test surface");
    const { surfaces, ...legacy } = model;
    if (!surfaces) throw Error("Missing test partition");
    const parts = indexGalleryParts([
      { ...model, surfaces: [first] },
      { ...model, surfaces: [first, first] },
      { ...model, surfaces: [] },
      { ...model, background: true },
      { ...legacy, part: "explicitOnly" },
    ]);
    expect(parts.at(0, 1)).toBeNull();
    expect(parts.at(0, -1)).toBeNull();
    expect(parts.at(0, 0.5)).toBeNull();
    expect(parts.at(0, 4)).toBeNull();
    expect(parts.at(1, 0)).toBeNull();
    expect(parts.at(2, 0)).toBeNull();
    expect(parts.at(3, 0)).toBeNull();
    expect(parts.at(4, 3)?.part).toBe("explicitOnly");
    expect(parts.byId.has(model.part)).toBe(false);
  });

  it("shares only the selected runs with Babylon and does not leak a draw or alter face numbering", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const source = fixture();
      const mesh = new Mesh(source.part, scene);
      const data = new VertexData();
      data.positions = source.positions;
      data.indices = source.indices;
      data.applyToMesh(mesh);
      const original = mesh.geometry;
      const chosen = indexGalleryParts([source]).byId.get("left.handle");
      const ranges = chosen?.draws[0]?.ranges;
      if (!chosen || !ranges) throw Error("Missing test selection");
      const mark = markPart(mesh, source, ranges, false);
      if (!mark) throw Error("Missing selection geometry");
      expect(mark.geometry).toBe(original);
      expect(mark.isPickable).toBe(false);
      expect(mark.subMeshes.map((range) => [range.indexStart, range.indexCount])).toEqual([
        [0, 3],
        [6, 6],
      ]);
      expect(mesh.subMeshes.map((range) => range.indexCount)).toEqual([12]);

      const hitAt = (x: number) =>
        scene.pickWithRay(
          new Ray(new Vector3(x, 0.2, 2), new Vector3(0, 0, -1)),
          (candidate) => candidate === mesh,
        )?.faceId ?? -1;
      expect(hitAt(2.2)).toBe(1);
      drawIntervals(mesh, ranges);
      expect(hitAt(2.2)).toBe(-1);
      expect(hitAt(4.2)).toBe(2);
      drawIntervals(mesh);
      expect(hitAt(2.2)).toBe(1);

      mesh.position.x = 8;
      expect(mark.computeWorldMatrix(true).getTranslation().x).toBe(8);
      expect(partBounds(chosen, [{ source, mesh }])?.center[0]).toBe(11.5);
      mark.dispose();
      expect(mesh.geometry).toBe(original);
      expect(mesh.getTotalIndices()).toBe(12);
      expect(scene.meshes).toEqual([mesh]);
      expect(scene.materials.some((finish) => finish.name === "semantic part tint")).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it("offers a quick alternate only for a certified output and preserves its own live clock", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const { surfaces, ...single } = fixture();
      if (!surfaces) throw Error("Missing fixture groups");
      const source = { ...single, part: "assembly.right.handle" };
      const mesh = new Mesh(source.part, scene);
      const player = createInteractionPlayer(
        {
          schemaVersion: 1,
          controls: [
            {
              id: "fold",
              path: ["rightAssembly"],
              label: "Right handle",
              initial: 0,
              durationTicks: 60,
              outputs: [{ part: source.part, kind: "translate", delta: [1, 0, 0] }],
            },
          ],
        },
        [{ source, mesh }],
        () => {},
      );
      const control = player.controlForPart(source.part);
      if (!control) throw Error("Missing direct control binding");
      expect(player.controlForPart("assembly.left.handle")).toBeUndefined();
      expect(player.controlForPart("assembly.right")).toBeUndefined();
      const open = nextPartTarget(control.stops, player.read(control).target);
      expect(open).toEqual({ label: "Open", value: 1 });
      player.target(control, 1);
      player.advance(0.5);
      expect(mesh.position.x).toBeGreaterThan(0);
      expect(nextPartTarget(control.stops, player.read(control).target)).toEqual({
        label: "Close",
        value: 0,
      });
      player.target(control, 0);
      player.advance(1);
      expect(mesh.position.x).toBeCloseTo(0);
      player.dispose();
      expect(player.controlForPart(source.part)).toBeUndefined();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it("uses exactly the authored destinations for stopped or multi-position controls", () => {
    const stops = [
      { id: "deck1", label: "Deck 1", value: 0.1 },
      { id: "deck2", label: "Deck 2", value: 0.45 },
      { id: "deck3", label: "Deck 3", value: 0.83 },
    ];
    expect(nextPartTarget(stops, 0.31)).toBe(stops[1]);
    expect(nextPartTarget(stops, 0.45)).toBe(stops[2]);
    expect(nextPartTarget(stops, 0.83)).toBe(stops[0]);
    expect(nextPartTarget(stops.slice(0, 1), 0.1)).toBeUndefined();
  });
});
