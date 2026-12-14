import { readFile } from "node:fs/promises";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { mountMechanismDraws } from "../../../apps/client/rendering/mechanism-draws";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { bundledKestrelSource } from "@scenurgy/atlas-pack";
import atlas from "@scenurgy/atlas-pack/gallery";
import { bundledTidemarkSource } from "@scenurgy/meridian-pack";
import meridian from "@scenurgy/meridian-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { retainedMember, rigidPoseError } from "./retained-pose-survey";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Replace the browser byte transport only. The provider still imports and
 * validates each shipped GLB, including its pinned digest and actual ranges.
 * @param resource - Trusted test path relative to the asset packs. */
function local(resource: string) {
  return (level: 0 | 1, signal: AbortSignal) => {
    signal.throwIfAborted();
    return readFile(
      new URL(
        "../../../asset-packs/" + resource + (level === 0 ? "-near.glb" : "-far.glb"),
        import.meta.url,
      ),
    );
  };
}

/** @param model - Bound Models geometry. @param member - Required owner.
 * @param poses - Optional live tick. @returns Extents measured from indices. */
function bounds(model: GalleryModel, member: string, poses: readonly MechanismPose[] = []) {
  const points = retainedMember(model, member, poses);
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1]),
    z = points.map((p) => p[2]);
  return {
    left: Math.min(...x),
    right: Math.max(...x),
    bottom: Math.min(...y),
    top: Math.max(...y),
    aft: Math.min(...z),
    fore: Math.max(...z),
  };
}

/** @param model - The real client partition. @param part - Expected independent
 * owner. @returns A round trip with no intermediate builds or pose resets. */
function trip(model: GalleryModel, part: string) {
  const plan = model.mechanisms,
    control = plan?.controls[0];
  if (!plan || !control) throw Error("Missing courier control");
  expect(plan.controls).toHaveLength(1);
  expect(control.path).toEqual([part]);
  const state = createMechanismState(plan);
  state.setTarget(control, 1, 0);
  const duration = control.durationTicks;
  const engine = new NullEngine();
  const scene = new Scene(engine);
  onTestFinished(() => {
    scene.dispose();
    engine.dispose();
  });
  // Independent oracle: the actual submitted Babylon buffers and matrices
  // must put the moving vertices where the clearance checks measured them.
  const project = mountMechanismDraws(scene, model);
  const moving = scene.meshes.filter((m) => m.name === part);
  expect(moving.length).toBeGreaterThan(0);
  const point = new Vector3();
  function verifyNative(poses: readonly MechanismPose[]) {
    project(poses);
    const expected = retainedMember(model, part, poses);
    let cursor = 0;
    let error = 0;
    for (const mesh of moving) {
      const matrix = mesh.computeWorldMatrix(true);
      const positions = mesh.getVerticesData("position");
      const indices = mesh.getIndices();
      if (!positions || !indices) throw Error("Missing courier draw");
      for (const i of new Set(indices)) {
        const v = expected[cursor++];
        if (!v) throw Error("Unaccounted vertex");
        Vector3.TransformCoordinatesFromFloatsToRef(
          Number(positions[3 * i]),
          Number(positions[3 * i + 1]),
          Number(positions[3 * i + 2]),
          matrix,
          point,
        );
        error = Math.max(
          error,
          Math.abs(v[0] - point.x),
          Math.abs(v[1] - point.y),
          Math.abs(v[2] - point.z),
        );
      }
    }
    expect(cursor).toBe(expected.length);
    expect(error).toBeLessThan(1e-6);
  }
  return {
    at: (f: number) => {
      const poses = state.poses(Math.round(f * duration));
      expect(poses.map((p) => p.part)).toEqual([part]);
      verifyNative(poses);
      return poses;
    },
    restore: () => {
      state.setTarget(control, 0, duration);
      verifyNative(state.poses(2 * duration));
      expect(rigidPoseError(model, state.poses(2 * duration), model)).toBeLessThan(1e-6);
    },
  };
}

for (const lod of ["near", "far"]) {
  for (const livery of ["survey", "rescue"])
    it("pins Kestrel glazing to its aft section in " + lod + " / " + livery, async () => {
      const transport = vi
        .spyOn(bundledKestrelSource, "read")
        .mockImplementation(local("atlas/courier/kestrel"));
      const card = atlas[0];
      if (!card) throw Error("Missing Atlas card");
      const model = bindMechanisms(await card.build({ lod, livery }));
      const { at, restore } = trip(model, "canopy");
      const dorsal = bounds(model, "dorsal");
      const rest = retainedMember(model, "canopy");
      const nose = rest.findIndex((p) => p[2] > 3.58 && p[1] < 1.94);
      if (nose < 0) throw Error("Kestrel fore station lost");
      let height = 1.92;
      for (let i = 0; i <= 24; i++) {
        const poses = at(i / 24);
        const hinge = poses[0];
        if (!hinge) throw Error("Missing canopy pose");
        const pivot = [0.29, 2.19, 0.6] as const;
        const pin = applyPose(pivot, { position: hinge.translation, rotation: hinge.rotation });
        pin.forEach((c, j) => {
          expect(c).toBeCloseTo(Number(pivot[j]), 6);
        });
        expect(bounds(model, "canopy", poses).aft).toBeGreaterThan(dorsal.fore + 0.4);
        const next = Number(retainedMember(model, "canopy", poses)[nose]?.[1]);
        expect(next).toBeGreaterThan(height);
        height = next;
      }
      expect(height).toBeGreaterThan(4.35);
      expect(retainedMember(model, "hull", at(1))).toEqual(retainedMember(model, "hull"));
      restore();
      expect(transport).toHaveBeenCalledTimes(1);
    });

  for (const finish of ["postal", "harbor"])
    it(
      "unloads Tidemark cargo clear of the bridge and floats in " + lod + " / " + finish,
      async () => {
        const transport = vi
          .spyOn(bundledTidemarkSource, "read")
          .mockImplementation(local("meridian/courier/tidemark"));
        const card = meridian[0];
        if (!card) throw Error("Missing Meridian card");
        const model = bindMechanisms(await card.build({ lod, finish }));
        const { at, restore } = trip(model, "mailChest");
        const deck = bounds(model, "bridge"),
          cabin = bounds(model, "wheelhouse");
        const port = bounds(model, "portRunner"),
          star = bounds(model, "starRunner");
        const rest = bounds(model, "mailChest");
        for (let i = 0; i <= 24; i++) {
          const box = bounds(model, "mailChest", at(i / 24));
          expect(box.left - port.right).toBeCloseTo(0.25, 5);
          expect(star.left - box.right).toBeCloseTo(0.25, 5);
          expect(box.fore).toBeLessThan(cabin.aft - 0.3);
          if (i <= 6) expect(box.fore).toBeCloseTo(rest.fore, 5);
          if (i >= 6 && i <= 18) expect(box.bottom - deck.top).toBeCloseTo(0.13, 5);
          if (i >= 18) expect(deck.aft - box.fore).toBeCloseTo(0.5, 5);
        }
        expect(bounds(model, "mailChest", at(1)).bottom).toBeCloseTo(0, 6);
        expect(retainedMember(model, "bridge", at(1))).toEqual(retainedMember(model, "bridge"));
        restore();
        expect(transport).toHaveBeenCalledTimes(1);
      },
    );
}
