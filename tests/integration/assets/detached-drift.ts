import { expect } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import type { DetachedSection } from "@scenurgy/asset-runtime";
import { detachedSections } from "../../../apps/client/gallery/range/sections";

/** @param section - Actual released group, not a synthetic chip.
 * @param axis - Principal direction of travel for this fixture.
 * @param scale - Model reference span.
 * @returns Nothing. Check the real presentation pool four seconds into
 * free drift, long after the cosmetic particles have expired. */
export function settledDrift(section: DetachedSection, axis: 1 | 2, scale: number) {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const groups = detachedSections(
    {
      scene,
      upload() {
        /* Only the shared pose is under test. */
      },
    },
    scale,
  );
  try {
    groups.add(section);
    const pivot = scene.meshes[0]?.parent;
    if (!pivot) throw Error("No pivot on the detached assembly");
    expect(scene.meshes.every((mesh) => mesh.parent === pivot)).toBe(true);
    const start = pivot.computeWorldMatrix(true).getTranslation().asArray()[axis] ?? NaN;
    expect(start).toBeCloseTo(section.position[axis], 3);
    for (let frame = 0; frame < 240; frame++) groups.tick(1 / 60, 0);
    const end = pivot.computeWorldMatrix(true).getTranslation().asArray()[axis] ?? NaN;
    expect(groups.count).toBe(1);
    expect(Math.abs(end - start)).toBeGreaterThan(scale * 0.04);
    expect(end).toBeCloseTo(section.position[axis] + 4 * section.velocity[axis], 3);
  } finally {
    groups.dispose();
    scene.dispose();
    engine.dispose();
  }
}
