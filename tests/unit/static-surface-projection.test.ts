import { expect, it } from "vitest";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { staticInspector } from "../../apps/client/rendering/static-surfaces/inspection";
import { makeStudy } from "../../apps/client/rendering/static-surfaces/study";
import {
  measureStaticSurfaces,
  studySlots,
} from "../../apps/client/rendering/static-surfaces/projection";
import type { StaticSurface } from "../../apps/client/rendering/static-surfaces/projection";

const frame = parseDurableId("fixture:surface-frame", "");

/** @param id - Instance identity rather than a style or scene name. @returns One known triangle
 * and an unreferenced vertex far away, deliberately unsuitable for deriving the camera's bounds. */
function triangle(id: string): StaticSurface {
  return {
    id,
    frame,
    geometry: {
      positions: new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 1000, 1000, 1000]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      indices: new Uint16Array([0, 1, 2]),
    },
  };
}

it("combines frame-space and translated local geometry without aliasing the frame or fitting unused vertices", () => {
  const a = triangle("a"),
    b = triangle("b");
  const local: StaticSurface = { ...b, originMetres: [-7, 3, 9] };
  const report = measureStaticSurfaces({ frame, surfaces: [a, local] });
  expect(report).toEqual({
    frame,
    surfaces: 2,
    vertices: 8,
    triangles: 2,
    bounds: { min: [-7, 0, 0], max: [1, 3, 10] },
  });
  expect(measureStaticSurfaces({ frame, surfaces: [local, a] })).toEqual(report);
  // Reordering, reusing a backing store or computing display extents never moves a caller's vertices.
  expect(Array.from(b.geometry.positions.slice(0, 6))).toEqual([0, 0, 0, 0, 0, 1]);
});

it("rejects malformed geometry and mixed frames before native upload rather than rendering a proxy", () => {
  const a = triangle("a"),
    geometry = a.geometry;
  const invalid: StaticSurface[] = [
    { ...a, frame: parseDurableId("other", "") },
    { ...a, originMetres: [100_000, 0, 0] },
    { ...a, tint: [1, NaN, 0] },
    { ...a, geometry: { ...geometry, indices: new Uint32Array([0, 2, 12]) } },
    { ...a, geometry: { ...geometry, indices: new Uint16Array([0, 2]) } },
    { ...a, geometry: { ...geometry, normals: new Float32Array(12) } },
    {
      ...a,
      geometry: {
        ...geometry,
        positions: new Float32Array([0, NaN, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]),
      },
    },
  ];
  for (const item of invalid)
    expect(() => measureStaticSurfaces({ frame, surfaces: [item] })).toThrow(RangeError);
  expect(() => measureStaticSurfaces({ frame, surfaces: [a, a] })).toThrow("identity");
  expect(() => measureStaticSurfaces({ frame, surfaces: [] })).toThrow("count");
});

it("bounds incoming declarations and retained backing allocations before scanning vertices", () => {
  const a = triangle("a");
  const surface = {
    ...a,
    geometry: {
      ...a.geometry,
      positions: new Float32Array(new ArrayBuffer(8 * 1024 * 1024 + 4), 0, 12),
    },
  };
  // A tiny view can still pin megabytes of source storage. Do not bypass the lease budget
  // because the visible subarray length is small or the actual drawing would only be one face.
  expect(() => measureStaticSurfaces({ frame, surfaces: [surface] })).toThrow("budget");
  expect(() =>
    measureStaticSurfaces({
      frame,
      surfaces: Array.from({ length: 33 }, (_, i) => triangle(String(i))),
    }),
  ).toThrow("count");
});

it("never hides a retained finish behind an inspection tint", () => {
  const geometry = triangle("terrain"),
    appearance = parseSymbol("rock:neutralStone", "");
  const applied = { ...geometry, appearance };
  // Changing the optical finish has no authority to alter a collider, pose or
  // visible triangle. Combining the two display contracts is ambiguous.
  expect(measureStaticSurfaces({ frame, surfaces: [applied] })).toEqual(
    measureStaticSurfaces({ frame, surfaces: [geometry] }),
  );
  expect(() =>
    measureStaticSurfaces({ frame, surfaces: [{ ...applied, tint: [0, 0, 0] }] }),
  ).toThrow("Conflicting surface appearance");
});

it("reads different parts sharing a finish from the actual triangle and preserves the hit frame", () => {
  const base = triangle("fixture:slab"),
    appearance = parseSymbol("rock:neutralStone", "");
  const construction = {
    parts: ["ledge", "face"].map((id) => ({
      id: parseLocalId(id, ""),
      type: parseSymbol("rock:Surface", ""),
      pose: { position: [0, 0, 0] as const, rotation: [0, 0, 0, 1] as const },
    })),
    slots: ["ledge", "face"].map((part) => ({
      id: parseLocalId(part + ".stone", ""),
      part: parseLocalId(part, ""),
      appearance,
      substance: parseSymbol("rock:stone", ""),
      optical: { kind: "opaque" as const },
    })),
  };
  const surface: StaticSurface = {
    ...base,
    appearance,
    construction,
    originMetres: [-7, 3, 9],
    geometry: {
      ...base.geometry,
      indices: new Uint16Array([0, 1, 2, 0, 2, 1]),
      surfaces: construction.slots.map((slot, i) => ({
        slot: slot.id,
        firstIndex: 3 * i,
        indexCount: 3,
      })),
    },
  };
  const inspect = staticInspector(surface),
    hit = new PickingInfo();
  hit.faceId = 1;
  hit.pickedPoint = new Vector3(-6.5, 3, 9.25);
  const picked = inspect(hit);
  expect(picked?.value).toMatchObject({ title: "fixture:slab · face", point: [-6.5, 3, 9.25] });
  expect(picked?.range).toMatchObject({ firstIndex: 3, indexCount: 3 });
  expect(picked?.value.fields).toContainEqual({ label: "Placement", value: "-7, 3, 9 m" });
  expect(
    staticInspector({ ...surface, appearance: parseSymbol("rock:other", "") })(hit),
  ).toBeNull();
  hit.faceId = 2;
  expect(inspect(hit)).toBeNull();
});

it("never promotes a display study into a bound substance or appearance", () => {
  const slab = triangle("unattributed");
  const display = { ...slab, tint: [0.42, 0.39, 0.31] as const, study: "timber" as const };
  const report = (surface: StaticSurface) => measureStaticSurfaces({ frame, surfaces: [surface] });
  expect(report(display)).toEqual(report(slab));
  expect(() => report({ ...slab, study: "slate" })).toThrow(/study/u);
  expect(() => report({ ...display, study: "foreign" } as unknown as StaticSurface)).toThrow(
    /study/u,
  );
  expect(() => report({ ...display, construction: { parts: [], slots: [] } })).toThrow(/study/u);
  expect(() => report({ ...display, appearance: parseSymbol("rock:neutralStone", "") })).toThrow(
    /appearance/u,
  );
  const hit = new PickingInfo();
  hit.faceId = 0;
  hit.pickedPoint = new Vector3(0.25, 0, 0.25);
  const fields = staticInspector(display)(hit)?.value.fields;
  expect(fields).toContainEqual({ label: "Finish study", value: "timber" });
  expect(fields?.map((f) => f.label)).not.toContain("Substance");
  expect(fields?.map((f) => f.label)).not.toContain("Material");
});

it("keeps unlike study shaders distinct in Babylon while a change of tint reuses the program", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const mesh = CreateBox("same-normal-source", {}, scene);
    const programs = new Map<string, string>();
    for (const slot of studySlots) {
      for (const strength of [0.32, 0.81]) {
        const material = makeStudy(slot, [0.5, strength, 0.3], scene);
        expect(material.metallic).toBe(0);
        expect(material.roughness).toBeGreaterThan(0.5);
        material.onEffectCreatedObservable.add(({ effect }) => {
          const prior = programs.get(slot);
          if (prior !== undefined) expect(effect.defines).toBe(prior);
          programs.set(slot, effect.defines);
        });
        await material.forceCompilationAsync(mesh);
      }
    }
    expect(new Set(programs.values()).size).toBe(studySlots.length);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
