import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { it, expect } from "vitest";
import { supportSurvey } from "../../apps/client/gallery/range/bearing";
import { fragments } from "../../apps/client/gallery/range/draws";
import { movingBody, tuple } from "../../apps/client/gallery/range/recoil";
import { createStage } from "../../apps/client/gallery/rendering/stage";
import { sampling } from "../../apps/client/gallery/rendering/quality";

const plate: GalleryMesh = {
  part: "foot",
  material: "stock",
  color: [0.3, 0.3, 0.3],
  // Last point is from a removed triangle. It is not a foot!
  positions: Float32Array.of(-3, 0, 1, 1, 0, -2, 1, 1, 2, -3, -99, 25),
  indices: Uint16Array.of(0, 1, 2),
};

it("keeps support when looking up beneath a deck, never supplies an orbit or absent floor", () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const stage = createStage(scene),
      quality = sampling("eco", engine.getCaps(), 500, 500, 1);
    stage.frame({ center: [5, -3, 21], size: [5, 4, 3], span: 5 });
    stage.environment(false, { profile: "deck" }, quality);
    stage.visibility(new Vector3(0, -30, 0), 300, true, false);
    expect(scene.getMeshByName("Floor")?.isEnabled()).toBe(false);
    expect(stage.supportY).toBeCloseTo(-5, 8);
    stage.environment(false, { profile: "landscape" }, quality);
    expect(stage.supportY).toBeCloseTo(-5, 8);
    stage.environment(true, undefined, quality);
    expect(stage.supportY).toBeUndefined();
    for (const profile of ["orbit", "interior"] as const) {
      stage.environment(false, { profile }, quality);
      expect(stage.supportY).toBeUndefined();
    }
    stage.environment(false, { profile: "deck", floor: "none" }, quality);
    expect(stage.supportY).toBeUndefined();
  } finally {
    engine.dispose();
  }
});

it("surveys live indices across a support change and keeps a tilted off-axis hit above its datum", () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const raised = {
      ...plate,
      positions: plate.positions.map((x, i) => (i % 3 === 1 ? x + 2 : x)),
    };
    const survey = supportSurvey([plate, raised, { ...plate, background: true }]);
    const body = movingBody({ scene, stock: () => [], supportY: 0 }, 10);
    const kick = {
      centre: [2, 1, 2],
      velocity: [0.05, -0.18, 0.1],
      spin: [0.04, 0.05, -0.06],
    } as const;
    body.react({ ...kick, bearing: survey([]) });
    body.tick(0.13);
    expect(Math.abs(body.node.rotationQuaternion?.x ?? 0)).toBeGreaterThan(0.001);
    for (let i = 0; i < 32; i++) {
      if (i % 5 === 0) body.react({ ...kick, bearing: survey([]) });
      body.tick(1 / 30);
      for (const index of plate.indices)
        expect(
          body.worldPoint([
            Number(plate.positions[index * 3]),
            Number(plate.positions[index * 3 + 1]),
            Number(plate.positions[index * 3 + 2]),
          ]).y,
        ).toBeGreaterThanOrEqual(-1e-6);
    }
    const next = survey([{ index: 0, mesh: { ...plate, indices: Uint16Array.of() } }]);
    expect(next[0]).toBe(2);
    body.react({ ...kick, bearing: next });
    body.tick(24);
    expect(body.worldPoint([-3, 2, 1]).y).toBeCloseTo(0, 6);
    expect(body.moving).toBe(false);
    expect(Math.abs(body.node.position.x)).toBeGreaterThan(0.01);
    const p = body.worldPoint([5, 6, 7]);
    const repick = body.ray(tuple(p), tuple(body.worldVector([0, 0, 1])));
    expect(Vector3.Distance(new Vector3(...repick.origin), new Vector3(5, 6, 7))).toBeLessThan(
      1e-5,
    );
    expect(survey([{ index: 3, mesh: plate }])[0]).toBe(0);
  } finally {
    engine.dispose();
  }
});

it.each([true, false])(
  "keeps rotating assemblies and chips on the physical receiver (gravity=%s)",
  (gravity) => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const supportY = -0.45;
    const host = {
      scene,
      supportY,
      stock: () => [],
      wake: () => {},
      original: () => undefined,
      upload(mesh: Mesh, source: GalleryMesh) {
        const data = new VertexData();
        data.positions = source.positions;
        data.indices = source.indices;
        data.applyToMesh(mesh);
      },
    };
    const body = movingBody(host, 10);
    const lease = fragments(host, 10, body);
    try {
      const drop = {
        position: [0, 1, 0],
        velocity: [0.7, -1, 0],
        spin: [0.15, 0.08, -0.34],
      } as const;
      const deep = {
        ...plate,
        positions: plate.positions.map((x, i) => (i % 3 === 1 ? x - 0.5 : x)),
      };
      lease.apply({
        changed: [],
        radius: 1,
        removed: 1,
        debris: [{ mesh: plate, ...drop, lifetime: 6 }],
        detached: [{ ...drop, meshes: [plate, deep], sources: [0, 1] }],
      });
      for (let i = 0; i < 120; i++) {
        lease.tick(1 / 30, gravity);
        let low = Infinity;
        for (const mesh of scene.meshes) {
          const p = mesh.getVerticesData("position");
          if (!p) throw Error("Missing released material");
          const matrix = mesh.computeWorldMatrix(true);
          for (const index of mesh.getIndices() ?? []) {
            const y = Vector3.TransformCoordinates(Vector3.FromArray(p, index * 3), matrix).y;
            expect(y).toBeGreaterThanOrEqual(supportY - 1e-5);
            low = Math.min(low, y);
          }
        }
        if (i >= 80) expect(low).toBeCloseTo(supportY, 5);
      }
      expect(lease.sectionCount).toBe(1);
      lease.tick(20, gravity);
      expect(lease.moving).toBe(false);
      expect(lease.count).toBe(0);
      expect(lease.sectionCount).toBe(1);
      lease.dispose();
      body.dispose();
      expect(scene.meshes.length).toBe(0);
    } finally {
      engine.dispose();
    }
  },
);
