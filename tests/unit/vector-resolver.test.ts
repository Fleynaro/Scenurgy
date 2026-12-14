import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  createResolver,
  assetResult,
  type Provider,
  type ResolveRequest,
} from "@scenurgy/generation-pack/providers";
import { skyFor } from "@scenurgy/generation-pack/sky";
const registry = (providers: readonly Provider[]) =>
  createResolver(providers, { includeDefaults: false });

/** Asymmetric on purpose: using only max.x would underestimate the width. */
const mesh: GalleryMesh = {
  positions: new Float32Array([-1, 0, 0, 2, 1, 0, 2, 0, 1]),
  indices: new Uint16Array([0, 1, 2]),
  part: "frame",
  material: "wood",
  color: [0.2, 0.18, 0.17],
};
const need: ResolveRequest = { classId: "seat", id: "landing", seed: 421, lod: 1 };
const compatible: Provider = {
  id: "test.wood",
  classes: ["seat"],
  build: (r) => Promise.resolve(assetResult(r, "test.wood", { width: 3 }, [mesh])),
};
const narrow: Provider = {
  id: "test.narrow",
  classes: ["seat"],
  build: (r) => Promise.resolve(assetResult(r, "test.narrow", { width: 2 }, [mesh])),
};

describe("Isolated vector provider selection", () => {
  it("measures actual native vertices and forbids invalid indices", () => {
    expect(assetResult(need, "frame", {}, [mesh]).asset?.min).toEqual({ x: -1, y: 0, z: 0 });
    expect(
      assetResult(need, "frame", {}, [{ ...mesh, indices: new Uint16Array([0, 2, 3]) }]).issue
        ?.code,
    ).toBe("failed");
    expect(assetResult({ ...need, maxWidth: 2 }, "frame", {}, [mesh]).issue?.code).toBe("conflict");
  });
  it("rejects duplicate identities and refuses a provider without the requested class", async () => {
    expect(() => registry([compatible, compatible])).toThrow();
    expect((await registry([compatible])({ ...need, classId: "desk" })).issue?.source).toBe(
      need.id,
    );
  });
  it("honours a physical pin regardless of registration order and disallows substitution when pinned", async () => {
    for (const providers of [
      [compatible, narrow],
      [narrow, compatible],
    ]) {
      const resolve = registry(providers),
        request = { ...need, params: { width: 3 } };
      expect((await resolve(request)).asset?.providerId).toBe(compatible.id);
      expect((await resolve({ ...request, providerId: narrow.id })).issue?.code).toBe(
        "unsupported",
      );
    }
  });
  it("rejects results cancelled during an asynchronous native operation", async () => {
    const controller = new AbortController();
    const result = registry([compatible])({ ...need, signal: controller.signal });
    controller.abort();
    expect((await result).issue?.code).toBe("cancelled");
  });
  it("uses daylight and the actual camera-relative night sky, not a baked floor texture", async () => {
    const day = await skyFor(998, 12, 2),
      night = await skyFor(998, 0, 2);
    expect(day.sun.y).toBeGreaterThan(0);
    expect(day.intensity).toBeGreaterThan(night.intensity);
    expect(day.stars).toHaveLength(0);
    expect(night.stars.length).toBeGreaterThan(0);
    for (const s of night.stars) {
      expect(s.background).toBe(true);
      expect(s.positions.length).toBeGreaterThan(30);
    }
  });
});
