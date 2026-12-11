import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type {
  AssetBounds,
  GeometryBatch,
  OpticalSurface,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  OpticalStamp,
  StaticOpticalInstance,
} from "../../../apps/client/perception/static-rays";

export const id = (s: string) => parseDurableId(s, ""),
  key = (s: string) => parseLocalId(s, ""),
  symbol = (s: string) => parseSymbol("fixture:" + s, "");
export const identity = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
export const stamp: OpticalStamp = {
  world: id("world:test"),
  timeline: id("timeline:one"),
  frame: id("frame:room"),
  worldRevision: 3,
  tick: 41,
  snapshotEpoch: 12,
};
export const patch = key("patch"),
  slot = key("face");
export const box = (lo: number, hi: number): AssetBounds => ({
  min: [-2, -2, lo],
  max: [2, 2, hi],
});
export const full = [box(-2, 2)];
export const segment = (x = 0, y = 0) => ({
  expected: stamp,
  from: [x, y, -2] as Vec3,
  to: [x, y, 2] as Vec3,
});
export const glass = { kind: "transmissive", transmittance: 0.8 } as const,
  wood = { kind: "opaque" } as const;

/**
 * Make a square from two indexed triangles. Its collider deliberately fills a
 * larger aperture; only the actual square should attenuate. All instances share
 * the material name and slot key. They do not share interface identity.
 * @param name - Stable installation identity. @param z - Distance from local XY plane to reference origin.
 * @param optical - Slot response. @param reverse - Reverse triangle order, not winding.
 * @returns A fresh prepared and built instance and its mutable source buffers for isolation tests.
 */
export function sheet(name: string, z: number, optical: OpticalSurface, reverse = false) {
  const prepared: PreparedAsset = {
    provider: symbol("panel"),
    packageDigest: "a".repeat(64),
    catalog: "b".repeat(64),
    dependencyFingerprint: "c".repeat(64),
    recipeVersion: 1,
    digest: "d".repeat(64),
    construction: {
      schemaVersion: 1,
      bounds: { min: [-1, -1, 0], max: [1, 1, 0] },
      accuracy: "exact",
      parts: [{ id: patch, pose: identity, type: symbol("Surface") }],
      slots: [
        { id: slot, part: patch, appearance: symbol("paint"), substance: symbol("stock"), optical },
      ],
      colliders: [
        {
          id: key("body"),
          part: patch,
          pose: identity,
          response: "solid",
          shape: { kind: "box", size: [4, 4, 0.1] },
        },
      ],
      attachments: [],
      supports: [],
      body: { kind: "static" },
      fracture: { kind: "none", reason: symbol("fixed") },
      lods: [
        { level: 0, deviation: 0, maxTriangles: 2, maxBytes: 1024, exactParts: [patch], ports: [] },
      ],
    },
  };
  const batch: GeometryBatch = {
    id: key("skin"),
    positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    mapping: { kind: "triplanar", metresPerUnit: 1 },
    indices: new Uint16Array(reverse ? [0, 2, 3, 0, 1, 2] : [0, 1, 2, 0, 2, 3]),
    surfaces: [{ firstIndex: 0, indexCount: 6, slot }],
  };
  const instance: StaticOpticalInstance = {
    id: id("object:" + name),
    pose: { position: [0, 0, z], rotation: identity.rotation },
    prepared,
    built: { schemaVersion: 1, recipe: prepared.digest, level: 0, geometry: [batch] },
    thinSheets: optical.kind === "transmissive" ? [slot] : [],
  };
  return { instance, batch };
}
