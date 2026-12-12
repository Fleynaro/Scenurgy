import { describe, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { worldsGallery } from "@scenurgy/cosmos-pack/worlds";
import { measure } from "../../apps/client/gallery/catalog";
import { createThumbnail } from "../../apps/client/gallery/rendering/thumbnail";
import { scatteringOpacity } from "../../apps/client/gallery/rendering/scattering-profile";
import { ScatteringShell } from "../../apps/client/gallery/rendering/scattering-shell";

const sample = { thickness: 0.022, density: 0.29 };
const tangent = Math.sqrt(1 - (1 - sample.thickness) ** 2);
const pane: GalleryMesh = {
  part: "sheet",
  material: "clear",
  color: [0.3, 0.63, 1],
  opacity: 0.6,
  positions: Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0),
  normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1),
  indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
};

describe("view-dependent optical shells", () => {
  it("peaks at the illuminated tangent, not at the outer silhouette or face centre", () => {
    const lit = (mu: number) => scatteringOpacity(sample, mu, 1);
    expect(lit(tangent)).toBeGreaterThan(0.75);
    expect(lit(1)).toBeLessThan(0.12);
    expect(lit(0)).toBe(0);
    expect(lit(-tangent)).toBe(0);
    expect(lit(0.01)).toBeLessThan(0.002);
    expect(lit(0.12)).toBeGreaterThan(lit(0.06));
    expect(lit(0.27)).toBeGreaterThan(lit(0.58));
    expect(scatteringOpacity(sample, tangent, -0.5)).toBe(0);
    expect(scatteringOpacity(sample, tangent, 0)).toBeLessThan(lit(tangent) * 0.35);
    expect(scatteringOpacity({ ...sample, density: 0 }, tangent, 1)).toBe(0);
  });
  it("responds to control changes and remains bounded through tangency", () => {
    for (const thickness of [0.0001, 0.006, 0.07, 0.25]) {
      const s = { thickness, density: 1 },
        mu = Math.sqrt(1 - (1 - thickness) ** 2);
      expect(scatteringOpacity(s, mu - 1e-9, 1)).toBeCloseTo(scatteringOpacity(s, mu + 1e-9, 1), 4);
      for (let i = 0; i <= 80; i++) {
        const depth = scatteringOpacity(s, i / 80, 0.5);
        if (!(depth >= 0 && depth < 1)) throw new Error("Optical depth escaped its range");
      }
    }
    expect(scatteringOpacity({ ...sample, density: 0.7 }, tangent, 1)).toBeGreaterThan(
      scatteringOpacity(sample, tangent, 1),
    );
  });
  it("rejects malformed optical declarations before rendering", () => {
    const accept = (m: GalleryMesh) => measure({ meshes: [m] });
    expect(accept({ ...pane, scatteringShell: sample }).triangles).toBe(2);
    for (const thickness of [NaN, 0, 0.251, Infinity])
      expect(() => accept({ ...pane, scatteringShell: { ...sample, thickness } })).toThrow(
        /scattering shell/iu,
      );
    for (const density of [-1, 1.01, NaN])
      expect(() => accept({ ...pane, scatteringShell: { ...sample, density } })).toThrow(
        /scattering shell/iu,
      );
    expect(() => accept({ ...pane, unlit: true, scatteringShell: sample })).toThrow(
      /scattering shell/iu,
    );
    const { normals, ...withoutNormals } = pane;
    expect(normals).toBeDefined();
    expect(() => accept({ ...withoutNormals, scatteringShell: sample })).toThrow(
      /scattering shell/iu,
    );
  });
  it("culls only the back of opt-in layers, leaving ordinary transparent sheets two-sided", () => {
    const peak = (mesh: GalleryMesh, angle: number) => {
      const image = createThumbnail({ meshes: [mesh] })(angle, 96, 96);
      let strongest = 0;
      for (let i = 3; i < image.length; i += 4) strongest = Math.max(strongest, image[i] ?? 0);
      return strongest;
    };
    for (const a of [0, Math.PI]) expect(peak(pane, a)).toBeGreaterThan(130);
    expect(peak({ ...pane, frontFacesOnly: true }, 0)).toBeGreaterThan(130);
    // The existing stage contact ellipse alone can contribute at most 48.
    expect(peak({ ...pane, frontFacesOnly: true }, Math.PI)).toBeLessThanOrEqual(48);
  });
  it("keeps airless bodies clean, separates clouds and preserves all three real levels", async () => {
    const b = worldsGallery.find((x) => x.id === "planet"),
      v = b?.presets[0]?.values;
    if (!b || !v) throw new Error("Missing planet recipe");
    const counts = [];
    for (const lod of ["near", "mid", "far"]) {
      const model = await b.build({ ...v, lod });
      counts.push(measure(model).triangles);
      const air = model.meshes.find((m) => m.part === "atmosphere");
      if (!air?.scatteringShell) throw new Error("Missing optical profile");
      expect(air.scatteringShell.density).toBe(v.atmosphere);
      expect(air.emission).toBeUndefined();
      expect(air.unlit).toBeUndefined();
      expect(model.meshes.filter((m) => m.frontFacesOnly).map((m) => m.part)).toEqual(["weather"]);
      expect(model.meshes.filter((m) => m.scatteringShell)).toHaveLength(1);
    }
    expect(counts).toEqual([53840, 7696, 2680]);
    const dry = await b.build({ ...v, lod: "mid", atmosphere: 0, clouds: 0 });
    expect(dry.meshes.map((m) => m.part)).toEqual(["planet"]);
    const thicker = await b.build({
      ...v,
      lod: "mid",
      clouds: 0,
      airHeight: 0.12,
      atmosphere: 0.56,
    });
    const atmosphere = thicker.meshes.find((m) => m.scatteringShell);
    expect(atmosphere?.scatteringShell?.thickness).toBeGreaterThan(0.1);
    expect(atmosphere?.scatteringShell?.density).toBe(0.56);
  }, 15000);
  it("rasterizes a sun-facing arc without leaking into the night side", async () => {
    const b = worldsGallery.find((x) => x.id === "planet"),
      v = b?.presets[0]?.values;
    if (!b || !v) throw new Error("Missing planet recipe");
    const model = await b.build({ ...v, lod: "mid" });
    const shell = model.meshes.find((m) => m.scatteringShell);
    if (!shell) throw new Error("Missing atmosphere");
    const draw = createThumbnail({ meshes: [shell] });
    const pixels = draw(0, 320, 320);
    // The key projects toward the upper left. Sample the lower-right
    // quadrant only for the night-side test: the left edge crosses twilight.
    const peak = (from: number, to: number, startX: number) => {
      let high = 0;
      for (let y = from; y < to; y++)
        for (let x = startX; x < 320; x++)
          high = Math.max(high, pixels[4 * (y * 320 + x) + 3] ?? 0);
      return high;
    };
    expect(peak(0, 90, 0)).toBeGreaterThan(135);
    expect(peak(249, 320, 160)).toBeLessThanOrEqual(48);
    expect(pixels[4 * (160 * 320 + 160) + 3]).toBeLessThan(38);
    expect(draw(Math.PI, 320, 320).some((v, i) => i % 4 === 3 && v !== pixels[i])).toBe(true);
  });
  it("injects a dedicated PBR optical closure and binds live incident direction without depth writes", async () => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    try {
      const camera = new ArcRotateCamera("view", 0.73, 1, 2, Vector3.Zero(), scene);
      const key = new DirectionalLight("key", new Vector3(0.38, -0.82, -0.46).normalize(), scene);
      const mesh = CreateSphere("shell", { diameter: 2, segments: 12 }, scene);
      const material = new PBRMaterial("optical", scene);
      mesh.material = material;
      const plugin = new ScatteringShell(material, sample, key, camera);
      let program = () => "";
      material.onEffectCreatedObservable.add(({ effect }) => {
        program = () => effect.fragmentSourceCode;
      });
      await material.forceCompilationAsync(mesh);
      expect(program()).toContain("float scatterAlpha=");
      expect(program().indexOf("float scatterAlpha=")).toBeGreaterThan(
        program().indexOf("vec4 finalColor="),
      );
      expect(material.backFaceCulling).toBe(true);
      expect(material.disableDepthWrite).toBe(true);
      expect(material.needAlphaBlending()).toBe(true);
      const buffer = new UniformBuffer(engine);
      const capture = vi.spyOn(buffer, "updateFloat3").mockImplementation(() => undefined);
      vi.spyOn(buffer, "updateFloat2").mockImplementation(() => undefined);
      plugin.bindForSubMesh(buffer);
      expect(capture).toHaveBeenCalledWith(
        "columnSun",
        -key.direction.x,
        -key.direction.y,
        -key.direction.z,
      );
      expect(capture).toHaveBeenCalledWith("parallelEye", 0, 0, 0);
      camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
      key.direction = new Vector3(-1, 0, 0);
      key.intensity = 0;
      capture.mockClear();
      plugin.bindForSubMesh(buffer);
      expect(capture).toHaveBeenCalledWith("columnPower", 0, 0, 0);
      expect(capture.mock.calls.find((c) => c[0] === "columnSun")?.[1]).toBe(1);
      const eye = capture.mock.calls.find((c) => c[0] === "parallelEye");
      expect(Math.hypot(eye?.[1] ?? 0, eye?.[2] ?? 0, eye?.[3] ?? 0)).toBeCloseTo(1);
      buffer.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
