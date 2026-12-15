import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { expect, it } from "vitest";
import { measure } from "../../apps/client/gallery/catalog";
import { windowChart } from "../../apps/client/gallery/rendering/window-chart";
import { WindowSurface } from "../../apps/client/gallery/rendering/window-surface";
import { sampling } from "../../apps/client/gallery/rendering/quality";
import { surfaces } from "../../apps/client/generation/materials";

function panes(angle = 0): GalleryMesh {
  const x = Math.cos(angle),
    z = -Math.sin(angle);
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const ranges = [];
  for (let i = 0; i < 4; i++) {
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 2],
      [-1, 2],
    ] as const) {
      const t = u + 2.2 * i;
      positions.push(24 + x * t, 53 + v, -36 + z * t);
      normals.push(-z, 0, x);
    }
    indices.push(...[0, 1, 2, 0, 2, 3].map((j) => 4 * i + j));
    ranges.push({
      part: "divided",
      slot: parseLocalId("window", "/test"),
      firstIndex: 6 * i,
      indexCount: 6,
      ...(i < 3 ? { windowOpening: i < 2 ? 39 : 18 } : {}),
    });
  }
  return {
    part: "sash",
    material: "sample",
    stock: "glass",
    opacity: 0.73,
    color: [0.2, 0.4, 0.5],
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    surfaces: ranges,
  };
}

it("registers mullions across a rotated multi-pane sash without connecting neighbours", () => {
  const reference = windowChart(panes());
  expect(reference?.length).toBe(64);
  expect(reference?.[0]).toBeCloseTo(0);
  expect(reference?.[4]).toBeCloseTo(2 / 4.2);
  expect(reference?.[16]).toBeCloseTo(2.2 / 4.2);
  expect(reference?.[20]).toBeCloseTo(1);
  expect(reference?.[32]).toBeCloseTo(0);
  expect(reference?.[3]).toBe(reference?.[19]);
  expect(reference?.[3]).not.toBe(reference?.[35]);
  expect(reference?.[51]).toBe(0);
  for (const yaw of [-2.6, -0.1, 0.4, Math.PI / 2, Math.PI]) {
    const chart = windowChart(panes(yaw));
    for (const [i, v] of reference?.entries() ?? []) expect(chart?.[i]).toBeCloseTo(v, 4);
  }
});

it("keeps role and seed identical across a divided opening and leaves adjacent glass plain", () => {
  const mesh = panes();
  for (const s of mesh.surfaces?.slice(0, 2) ?? []) Object.assign(s, { windowRoom: 2 });
  const chart = windowChart(mesh);
  expect(Math.floor((chart?.[3] ?? 0) / 2)).toBe(2);
  expect(chart?.[3]).toBe(chart?.[19]);
  expect(chart?.[35]).toBeLessThan(1);
  expect(chart?.[51]).toBe(0);
  Object.assign(mesh.surfaces?.[1] ?? {}, { windowRoom: 3 });
  expect(windowChart(mesh)?.[3]).toBeLessThan(1);
});

it("rejects malformed window markers and keeps unsupported materials plain", () => {
  for (const bad of [0, -1, 1e12, 1.5, NaN, Infinity]) {
    const m = panes();
    Object.assign(m.surfaces?.[0] ?? {}, { windowOpening: bad });
    expect(() => measure({ meshes: [m] })).toThrow();
  }
  for (const use of [9, 10]) {
    const mesh = panes();
    for (const s of mesh.surfaces?.slice(0, 2) ?? []) Object.assign(s, { windowRoom: use });
    expect(() => measure({ meshes: [mesh] })).not.toThrow();
    expect(Math.floor((windowChart(mesh)?.[3] ?? 0) / 2)).toBe(use);
  }
  for (const invalid of [0, 11, 1.1, "2", NaN]) {
    const mesh = panes();
    Object.assign(mesh.surfaces?.[0] ?? {}, { windowRoom: invalid });
    expect(() => measure({ meshes: [mesh] })).toThrow();
  }
  const ordinary = panes();
  Object.assign(ordinary.surfaces?.[3] ?? {}, { windowRoom: 1 });
  expect(() => measure({ meshes: [ordinary] })).toThrow();
  expect(windowChart({ ...panes(), stock: "brick" })).toBeUndefined();
  expect(windowChart({ ...panes(), unlit: true })).toBeUndefined();
});

it("distinguishes glass draws, compiles all tiers and omits the channel without derivatives", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const caps = engine.getCaps();
    for (const enabled of [true, false]) {
      Object.assign(caps, { standardDerivatives: enabled });
      const make = surfaces(scene, sampling("hd", caps, 512, 512, 1));
      const m = panes();
      const display = make(m);
      const plain = make({
        ...m,
        surfaces:
          m.surfaces?.map(({ part, slot, firstIndex, indexCount }) => ({
            part,
            slot,
            firstIndex,
            indexCount,
          })) ?? [],
      });
      expect(plain.isVerticesDataPresent("paneFrame")).toBe(false);
      expect(display.isVerticesDataPresent("paneFrame")).toBe(enabled);
      expect(display.material === plain.material).toBe(!enabled);
      if (!enabled) continue;
      const material = display.material;
      expect(material).toBeInstanceOf(PBRMaterial);
      if (!(material instanceof PBRMaterial)) throw Error("No PBR");
      const plugin = material.pluginManager?.getPlugin("WindowSurface");
      if (!(plugin instanceof WindowSurface)) throw Error("No room");
      let defines = "";
      material.onEffectCreatedObservable.add(({ effect }) => {
        defines = effect.defines;
      });
      for (const tier of ["standard", "hd", "ultra", "eco"] as const) {
        make.setQuality(sampling(tier, caps, 512, 512, 1));
        expect(display.material).toBe(material);
        expect(make({ ...m, part: "streamed" }).material).toBe(material);
        await material.forceCompilationAsync(display);
        expect(defines.includes("SCENURGY_ROOMS")).toBe(tier === "ultra" || tier === "hd");
        expect(defines.includes("SCENURGY_ROOM_EXTRA")).toBe(tier === "ultra");
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
