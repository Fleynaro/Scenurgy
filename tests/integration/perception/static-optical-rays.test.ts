import { expect, it, vi } from "vitest";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type {
  AssetBounds,
  GeometryBatch,
  OpticalSurface,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import { createStaticOpticalRays } from "../../../apps/client/perception/static-rays";
import type {
  OpticalStamp,
  StaticOpticalInstance,
} from "../../../apps/client/perception/static-rays";

const id = (s: string) => parseDurableId(s, ""),
  key = (s: string) => parseLocalId(s, ""),
  symbol = (s: string) => parseSymbol("fixture:" + s, "");
const identity = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
const stamp: OpticalStamp = {
  world: id("world:test"),
  timeline: id("timeline:one"),
  frame: id("frame:room"),
  worldRevision: 3,
  tick: 41,
  snapshotEpoch: 12,
};
const patch = key("patch"),
  slot = key("face");
const box = (lo: number, hi: number): AssetBounds => ({ min: [-2, -2, lo], max: [2, 2, hi] });
const full = [box(-2, 2)];
const segment = (x = 0, y = 0) => ({
  expected: stamp,
  from: [x, y, -2] as Vec3,
  to: [x, y, 2] as Vec3,
});
const glass = { kind: "transmissive", transmittance: 0.8 } as const,
  wood = { kind: "opaque" } as const;

/**
 * Make a square from two indexed triangles. Its collider deliberately fills a
 * larger aperture; only the actual square should attenuate. All instances share
 * the material name and slot key. They do not share interface identity.
 * @param name - Stable installation identity. @param z - Distance from local XY plane to reference origin.
 * @param optical - Slot response. @param reverse - Reverse triangle order, not winding.
 * @returns A fresh prepared and built instance and its mutable source buffers for isolation tests.
 */
function sheet(name: string, z: number, optical: OpticalSurface, reverse = false) {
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

it("multiplies two distinct shared-material panes once each on their common triangle diagonal", () => {
  for (const rev of [false, true]) {
    const a = sheet("a", 0, glass, rev).instance,
      b = sheet("b", 0.1, glass, !rev).instance;
    const cast = createStaticOpticalRays(stamp, full, rev ? [a, b] : [b, a]);
    // Passing exactly through both tessellation seams gives four raw hits, two
    // physical crossings, and the hand-calculated 0.8 × 0.8 transmission.
    const result = cast(segment());
    if (result.kind !== "Clear") throw new Error("Expected covered, open ray");
    expect(result.crossings).toBe(2);
    expect(result.transmission).toBeCloseTo(0.64, 14);
    expect(cast(segment(0.35, -0.1))).toEqual(result);
    // A solid collider fills this point, but no emitted triangle does.
    expect(cast(segment(1.5))).toEqual({ kind: "Clear", crossings: 0, transmission: 1 });
  }
});

it("stops at the nearest actual opaque part, but never sees across a cold gap", () => {
  const blocker = sheet("shutter", -1, wood).instance,
    pane = sheet("glass", -1.5, glass).instance;
  const behind = sheet("hidden", 1, wood).instance;
  const cast = createStaticOpticalRays(
    stamp,
    [box(-2, -0.4), box(0.4, 2)],
    [behind, blocker, pane],
  );
  expect(cast(segment())).toMatchObject({
    kind: "Blocked",
    surface: { instance: blocker.id, part: patch, slot },
    distance: 1,
    crossings: 2,
  });
  const unresolved = createStaticOpticalRays(
    stamp,
    [box(-2, -1.2), box(-0.9, 2)],
    [behind, blocker, pane],
  );
  expect(unresolved(segment())).toEqual({ kind: "Unknown", reason: "CoverageGap" });
  // Adjacent certified cells can cover the whole segment. A submillimetre
  // gap may not be filled merely because the two extremes are resident.
  expect(createStaticOpticalRays(stamp, [box(-2, 0), box(0, 2)], [])(segment()).kind).toBe("Clear");
  expect(createStaticOpticalRays(stamp, [box(-2, 0), box(0.0001, 2)], [])(segment())).toEqual({
    kind: "Unknown",
    reason: "CoverageGap",
  });
});

it("retains uncertainty at ambiguous crossings and for unspecified optical conventions", () => {
  const a = sheet("a", 0, glass).instance,
    b = sheet("b", 1e-9, glass).instance;
  expect(createStaticOpticalRays(stamp, full, [a, b])(segment())).toEqual({
    kind: "Unknown",
    reason: "AmbiguousCrossing",
  });
  expect(createStaticOpticalRays(stamp, full, [{ ...a, thinSheets: [] }])(segment())).toEqual({
    kind: "Unknown",
    reason: "UnsupportedOptics",
  });
  const cast = createStaticOpticalRays(stamp, full, [a]);
  // Traversing in the sheet's plane is not a certified transparent crossing.
  expect(cast({ expected: stamp, from: [-2, 0, 0], to: [2, 0, 0] })).toEqual({
    kind: "Unknown",
    reason: "AmbiguousCrossing",
  });
  const ignored = sheet("guide", 0, { kind: "ignored", reason: symbol("guide") }).instance;
  expect(createStaticOpticalRays(stamp, full, [ignored])(segment())).toEqual({
    kind: "Clear",
    transmission: 1,
    crossings: 0,
  });
});

it("rejects malformed surfaces, detaches captured geometry, and fences pose changes at unchanged revision", () => {
  const { instance, batch } = sheet("fixed", 0, wood);
  const cast = createStaticOpticalRays(stamp, full, [instance]);
  batch.positions.fill(0);
  expect(cast(segment()).kind).toBe("Blocked");
  expect(() => createStaticOpticalRays(stamp, full, [instance])).toThrow();
  expect(
    cast({ ...segment(), expected: { ...stamp, snapshotEpoch: stamp.snapshotEpoch + 1 } }),
  ).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
  expect(cast({ ...segment(), expected: { ...stamp, tick: stamp.tick + 1 } })).toEqual({
    kind: "Unknown",
    reason: "StaleSnapshot",
  });
  expect(cast({ ...segment(), expected: { ...stamp, timeline: id("timeline:other") } })).toEqual({
    kind: "Unknown",
    reason: "StaleSnapshot",
  });
  expect(() => cast({ expected: stamp, from: [0, 0, 0], to: [0, 0, 0] })).toThrow();
});

it("bounds raw hits and BVH work without treating a partial scan as a clear path", () => {
  const a = sheet("a", 0, glass).instance;
  const finish = vi.fn(() => {
    throw new Error("offline exporter");
  });
  expect(
    createStaticOpticalRays(
      stamp,
      full,
      [a],
      { maxDistance: 10, maxVisits: 100, maxHits: 1 },
      () => ({ finish }),
    )(segment()),
  ).toEqual({ kind: "Unknown", reason: "HitBudget" });
  expect(finish).toHaveBeenCalledWith("ok", "HitBudget", {
    "scenurgy.optics.visits": 3,
    "scenurgy.optics.raw_hits": 2,
  });
  expect(
    createStaticOpticalRays(stamp, full, [a], { maxDistance: 10, maxVisits: 1, maxHits: 5 })(
      segment(),
    ),
  ).toEqual({ kind: "Unknown", reason: "WorkBudget" });
  // More than a single BVH leaf: neither colliders nor traversal order should
  // change the nearest known opaque interface and its metric distance.
  const panels = Array.from(
    { length: 12 },
    (_, i) => sheet("panel" + String(i), -1 + i / 8, wood).instance,
  );
  expect(createStaticOpticalRays(stamp, full, panels.reverse())(segment())).toMatchObject({
    kind: "Blocked",
    distance: 1,
  });
});

it("requires an actually planar thin sheet and a correctly transformed common frame", () => {
  const { instance, batch } = sheet("warped", 0, glass);
  // Warping one corner preserves a legitimate, nondegenerate indexed shell.
  // A type label saying "pane" cannot certify the planar crossing convention.
  batch.positions[11] = 0.02;
  const warped: StaticOpticalInstance = {
    ...instance,
    prepared: {
      ...instance.prepared,
      construction: {
        ...instance.prepared.construction,
        accuracy: "conservative",
        bounds: { min: [-1, -1, 0], max: [1, 1, 0.021] },
      },
    },
  };
  expect(createStaticOpticalRays(stamp, full, [warped])(segment(0.25, -0.1))).toEqual({
    kind: "Unknown",
    reason: "UnsupportedOptics",
  });
  // A 180-degree yaw turns the authored normal away. Optical surfaces are
  // two-sided and lie in the instance's transformed plane, not the collider.
  const rotated = sheet("turned", 0, wood).instance;
  const cast = createStaticOpticalRays(stamp, full, [
    { ...rotated, pose: { position: [0, 0, 0.5], rotation: [0, 1, 0, 0] } },
  ]);
  expect(cast(segment(0.25, 0))).toMatchObject({ kind: "Blocked", distance: 2.5 });
});
