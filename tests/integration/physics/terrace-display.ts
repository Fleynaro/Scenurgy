import { Ray } from "@babylonjs/core/Culling/ray";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { WorldJournal } from "@scenurgy/world";
import { expect } from "vitest";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import { installTerraceDetail } from "../../../apps/client/player/capabilities/terrace-detail";
import { terraceProjection } from "../../../apps/client/player/capabilities/terrace-projection";
import { sheetLimit } from "../../../apps/client/rendering/static-surfaces/lattice";
import type { FaceSheet } from "../../../apps/client/rendering/static-surfaces/lattice";
import { makeStudy } from "../../../apps/client/rendering/static-surfaces/study";
import { uploadSurface } from "../../../apps/client/rendering/static-surfaces/upload";

type District = Parameters<typeof terraceProjection>[1];

/** Upload *all* actual surfaces to the same scene as native bodies. NullEngine
 * doesn't shade; these rays interrogate retained Babylon triangles, not pixels. */
export function present(scene: Scene, journal: WorldJournal, district: District, cap?: FaceSheet) {
  const part = district.parts.find((p) => p.physical.run?.cut),
    run = part?.physical.run,
    cut = run?.cut;
  if (!run || !cut || !part.offer.owner) throw Error("No covered profile");
  const id = part.offer.owner + "/rock";
  const { surfaces } = terraceProjection(journal, district, { finishStudy: true }).scene;
  for (const s of surfaces) {
    const m = new Mesh(s.id, scene);
    m.position.set(...(s.originMetres ?? ([0, 0, 0] as const)));
    m.material =
      s.study && s.tint ? makeStudy(s.study, s.tint, scene) : new StandardMaterial(s.id, scene);
    m.sideOrientation = Material.CounterClockWiseSideOrientation;
    uploadSurface(m, s.id === id && cap ? cap : s.geometry);
    m.freezeWorldMatrix();
  }
  const mesh = scene.getMeshByName(id);
  if (!(mesh instanceof Mesh)) throw Error("No projected rock");
  const identity = mesh.uniqueId;
  const { cellMm, originMm } = cut.field;
  const x = run.start / 1000,
    z = run.z / 1000,
    floor = (originMm[1] + cellMm * cut.walk.floor) / 1000,
    roof = floor + (cut.walk.headroomCells * cellMm) / 1000,
    gate = x + (cut.walk.gate * cellMm) / 1000,
    end = (run.end + 2 * cellMm) / 1000;
  const sight: Vec3 = [x - 0.65, floor + 1.4, z];
  function pick(from: Vec3, dir: Vec3, expected?: number) {
    const hit = scene.pickWithRay(new Ray(new Vector3(...from), new Vector3(...dir), 24));
    if (expected === undefined) {
      expect(hit?.hit).toBe(false);
      return;
    }
    if (!hit?.hit || !hit.pickedPoint) throw Error("No rock intersection");
    expect(hit.pickedMesh?.uniqueId).toBe(identity);
    expect(hit.pickedPoint[dir[0] ? "x" : "y"]).toBeCloseTo(expected, 4);
  }
  function optical() {
    pick(sight, [1, 0, 0], cap ? gate : end);
    pick([gate - 0.6, floor + 1, z], [0, 1, 0]);
    if (!cap) {
      pick([gate + 0.75, floor + 1, z], [0, 1, 0], roof);
      pick([gate + 0.75, floor + 1, z], [0, -1, 0], floor);
    }
  }
  return {
    mesh,
    x,
    z,
    floor,
    gate,
    end,
    roof,
    sight,
    optical,
    open: (signal: AbortSignal) => installTerraceDetail(journal, district, scene, signal),
  };
}

/** Independent ray barriers with complete current coverage. Never accept
 * missing hits merely because a renderer sees a hole. */
export function physical(
  scene: Scene,
  current: () => SolidRayDomain,
  display: ReturnType<typeof present>,
  rock: DurableId,
) {
  const ray = createSolidRayQuery(scene, current, 24, 0.00001);
  const { sight, gate, end, floor, roof, z } = display;
  function at(from: Vec3, to: Vec3, axis: 0 | 1, expected: number) {
    const result = ray({ ...current(), from, to });
    if (result.kind !== "Hit") throw Error("Missing contact " + JSON.stringify(result));
    expect(result.owner).toBe(rock);
    expect(result.position[axis]).toBeCloseTo(expected, 4);
  }
  at(sight, [end + 0.25, sight[1], z], 0, end);
  at([gate + 0.75, floor + 1, z], [gate + 0.75, floor - 0.25, z], 1, floor);
  at([gate + 0.75, floor + 1, z], [gate + 0.75, roof + 0.25, z], 1, roof);
}

/** Capture object identities as well as coordinates. Rematerialising the same
 * triangles into another body at the same coordinates must fail this check. */
export function checkIdentity(
  scene: Scene,
  engine: PhysicsEngine,
  current: () => SolidRayDomain,
  display: ReturnType<typeof present>,
  detail: NonNullable<Awaited<ReturnType<typeof installTerraceDetail>>>,
) {
  const snapshot = engine.getBodies().map((body) => ({
    body,
    shape: body.shape,
    node: body.transformNode,
    owner: current().owners.get(body),
    pose: Array.from(body.transformNode.computeWorldMatrix(true).m),
  }));
  const mesh = display.mesh,
    material = mesh.material,
    original = mesh.getTotalIndices();
  const meshCount = scene.meshes.length,
    geometries = scene.geometries.length;
  return () => {
    expect(engine.getBodies()).toHaveLength(snapshot.length);
    for (const [i, s] of snapshot.entries()) {
      const b = engine.getBodies()[i];
      if (!b) throw Error("Lost body");
      expect(b === s.body && b.shape === s.shape && b.transformNode === s.node).toBe(true);
      expect(current().owners.get(b)).toBe(s.owner);
      expect(Array.from(b.transformNode.computeWorldMatrix(true).m)).toEqual(s.pose);
    }
    expect(detail.current()).toBe(true);
    expect(detail.frame).toBe(current().frame);
    expect(snapshot.some((s) => s.owner === detail.owner)).toBe(true);
    expect(mesh.isEnabled() && mesh.material === material).toBe(true);
    expect(scene.meshes).toHaveLength(meshCount);
    expect(scene.geometries).toHaveLength(geometries);
    const state = detail.read();
    expect(state?.triangles).toBe(mesh.getTotalIndices() / 3);
    if (state?.tier === "cells") expect(mesh.getTotalIndices()).toBe(original);
    else expect(mesh.getTotalIndices()).toBeLessThan(original * 0.75);
    expect(detail.stats()).toMatchObject({ leases: 1, units: 1, running: 0 });
    expect(detail.stats().peakChargedBytes).toBeLessThanOrEqual(2 * sheetLimit);
    display.optical();
    physical(scene, current, display, detail.owner);
  };
}
