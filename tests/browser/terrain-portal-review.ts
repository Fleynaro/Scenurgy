import { EngineStore } from "@babylonjs/core/Engines/engineStore";
import { openStaticSurfaceView } from "../../apps/client/rendering/static-surfaces";
import { fixture, build } from "../integration/nature/volume-fixture";
import { verifyTerrainPortal } from "@scenurgy/nature-pack";

/** Fixed site and portal views; this test-only venue never modifies the game shell or makes a
 * production registration claim. The neutral rock material is for inspecting submitted faces. */
const views = {
  overview: [
    [-11, 8, -3],
    [2.2, 1.5, 10.3],
  ],
  mouth: [
    [-4, 1.7, 10.5],
    [5, 1.4, 10.5],
  ],
  inside: [
    [5.9, 1.25, 11.5],
    [-2, 1.45, 9.3],
  ],
  west: [
    [-13, 2, 11],
    [1.5, 2, 11],
  ],
  east: [
    [24, 2, 11],
    [2, 2, 11],
  ],
  north: [
    [3, 2, 31],
    [3, 2, 11],
  ],
  south: [
    [3, 2, -9],
    [3, 2, 11],
  ],
} as const;
export type PortalView = keyof typeof views;

/** @returns Derived source fixture, Babylon triangle picks and a deterministic screenshot interface.
 * The production renderer owns real interactive controls, GPU resources and all subsequent paints. */
async function open() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("Missing canvas");
  const { q, p } = fixture(),
    volume = build(q),
    verified = verifyTerrainPortal(q, p, volume);
  if (verified.kind !== "Verified") throw Error("Refusing to display an unverified aperture");
  const enginesBefore = EngineStore.Instances.length,
    lifecycle = new AbortController();
  const view = await openStaticSurfaceView(
    canvas,
    {
      frame: q.frame,
      surfaces: [
        {
          id: "actual-rock",
          frame: volume.frame,
          geometry: volume.geometry,
          tint: [0.65, 0.55, 0.44],
        },
      ],
    },
    { signal: lifecycle.signal, camera: { eye: views.overview[0], target: views.overview[1] } },
  );
  // The worker/host may reclaim its buffers after installation. Picking and drawing must still
  // use the checked lease-owned CPU/GPU streams, not a stale shared typed-array reference.
  const faceCount = verified.boundaryFaces;
  volume.geometry.positions.fill(0);
  const back = view.pickRay([0, 1.4, 10.5], [1, 0, 0], 10),
    roof = view.pickRay([5, 1, 10.5], [0, 1, 0], 8);
  return {
    report: {
      backX: back?.point[0],
      roofY: roof?.point[1],
      backId: back?.id,
      faces: faceCount,
      indices: view.report().triangles * 3,
    },
    paint: (name: PortalView) => {
      const [eye, target] = views[name],
        orthographic = ["west", "east", "north", "south"].includes(name);
      view.setCamera({ eye, target, ...(orthographic ? { orthographicWidthMetres: 16 } : {}) });
    },
    close: () => {
      lifecycle.abort();
      view.dispose();
      view.dispose(); // All three teardown paths must be idempotent.
      return EngineStore.Instances.length - enginesBefore;
    },
  };
}
declare global {
  interface Window {
    volumeInspection: ReturnType<typeof open>;
  }
}
window.volumeInspection = open();
