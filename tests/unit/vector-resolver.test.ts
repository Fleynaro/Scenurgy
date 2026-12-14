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
  it("checks the final scalar of every streamed vertex channel and both index widths", () => {
    const normals = new Float32Array(9);
    const colors = new Float32Array(12);
    const uv = new Float32Array(6);
    const surfaceMap = { width: 1, height: 1, rgba: new Uint8Array(4), uv };
    for (const indices of [new Uint16Array([0, 1, 2]), new Uint32Array([0, 1, 2])]) {
      const check = () =>
        assetResult(need, "frame", {}, [{ ...mesh, indices, normals, colors, surfaceMap }]);
      expect(check().issue).toBeUndefined();
      for (const channel of [normals, colors, uv]) {
        for (const n of [NaN, Infinity, -Infinity]) {
          channel[channel.length - 1] = n;
          expect(check().issue?.code).toBe("failed");
        }
        channel[channel.length - 1] = 0;
      }
      indices[2] = 3;
      expect(check().issue?.code).toBe("failed");
    }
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
  it("reserves the measured union without moving the original pivot or inflating normal draws", async () => {
    const calls: number[] = [];
    const varying: Provider = {
      id: "test.crown",
      classes: ["seat"],
      variableFootprint: true,
      build(r) {
        calls.push(r.lod);
        const positions = mesh.positions.slice();
        // Equal-width shapes, biased left at Near and to the right at Mid.
        const shift = r.lod === 2 ? 0 : r.lod === 1 ? 4 : -2;
        for (const i of [0, 3, 6]) positions[i] = Number(positions[i]) + shift;
        return Promise.resolve(assetResult(r, this.id, {}, [{ ...mesh, positions }]));
      },
    };
    const resolve = registry([varying]);
    const point = { ...need, lod: 2 as const };
    const visible = await resolve(point);
    expect(calls).toEqual([2]);
    const reservation = await resolve({ ...point, reserveLods: true });
    expect(calls).toEqual([2, 2, 0, 1]);
    expect(reservation.asset?.anchor).toEqual({ x: 0.5, y: 0, z: 0.5 });
    expect(reservation.asset?.min.x).toBe(-3);
    expect(reservation.asset?.max.x).toBe(6);
    expect(reservation.asset?.meshes).toEqual(visible.asset?.meshes);
    const refused = await resolve({ ...point, reserveLods: true, maxWidth: 4 });
    expect(refused.issue?.code).toBe("conflict");
    const single = registry([{ id: varying.id, classes: varying.classes, build: varying.build }]);
    calls.length = 0;
    await single({ ...point, reserveLods: true });
    expect(calls).toEqual([2]);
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
