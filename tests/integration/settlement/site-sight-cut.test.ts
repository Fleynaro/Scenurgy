import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { inspectResident } from "../../../apps/client/rendering/site/resident-sight";
import { installSiteGround } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { native } from "../physics/static-contact-scene";
import { sectionTimeline, sightCut } from "./site-sight-cut";

it.each([false, true])(
  "does not see a collapsed survey section through a joined resident upload (raster %s)",
  async (raster) => {
    const input = sightCut(raster);
    const { eye, draw, source, plan, geometry } = input;
    const signal = new AbortController().signal;
    const surface = await readSiteSurfaces(geometry, plan, signal);
    if (!surface) throw Error("Missing physical survey");
    const original = source.indices.slice(),
      unmasked = draw.indices.slice();
    await native(async (scene, physics) => {
      const local = await installSiteGround(scene, plan, surface, signal);
      if (!local) throw Error("No original ground");
      try {
        let checkedReplacement = false;
        const events = sectionTimeline(scene, input, (mesh, joined) => {
          const slots = mesh.getIndices();
          if (!slots || slots.length !== unmasked.length) throw Error("Missing upload");
          // Babylon keeps the applied array, not a separately allocated
          // readback. Repeated lookups (including the geometry) must agree.
          expect(mesh.getIndices()).toBe(slots);
          expect(mesh.geometry?.getIndices()).toBe(slots);
          expect(slots === draw.indices).toBe(!joined);
          for (const p of draw.parts) {
            const collapsed = joined && p.owner === null && p.part === "geologic-section";
            for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++)
              if (slots[i] !== (collapsed ? 0 : unmasked[i])) throw Error("Wrong index cut");
          }
          if (joined && !checkedReplacement) {
            // A later binding of the same mesh must not inherit the mask
            // just because the signed switch still remembers its last call.
            try {
              // Try a fresh draw and a direct restore of the old draw.
              // Both physically carry the wall; neither is the collapsed array.
              for (const bound of [{ ...draw, indices: draw.indices.slice() }, draw]) {
                mesh.setIndices(bound.indices, null, false, true);
                const near = inspectResident(
                  new Map([[mesh, bound]]),
                  [eye.x, eye.y, eye.z],
                  [1, 0, 0],
                  0.8,
                );
                expect(near?.part).toBe("geologic-section");
              }
              checkedReplacement = true;
            } finally {
              mesh.setIndices(slots, null, false, true);
            }
          }
          // A deliberate optical mask cannot withdraw a physical owner.
          const hit = physics.raycast(eye, eye.add(Vector3.Right()));
          expect(hit.hitPointWorld.x).toBeCloseTo(eye.x + 0.5, 4);
          const body = hit.body;
          expect(body && local.current().owners.get(body)).toBe("survey:land");
        });
        expect(checkedReplacement).toBe(true);
        expect(source.indices).toEqual(original);
        expect(draw.indices).toEqual(unmasked);
        const cut = "geologic-section";
        const front = ["front", cut, cut],
          rear = ["rear", null, cut],
          clear = [null, null, null];
        expect(events).toEqual([front, rear, rear, clear, rear, front, rear, rear, front]);
      } finally {
        local.dispose();
      }
    });
  },
);
