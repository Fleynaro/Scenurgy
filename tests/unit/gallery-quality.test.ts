import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { GallerySurfaceMapBudget } from "@scenurgy/asset-sdk";
import type { GalleryMesh, GalleryStage, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { describe, expect, it } from "vitest";
import { measureModel, orbitRadius } from "../../apps/client/gallery/rendering/bounds";
import { contextHost } from "../../apps/client/gallery/rendering/context";
import { StockGrain, Microstructure } from "../../apps/client/gallery/rendering/microstructure";
import {
  admittedStage,
  mipBytes,
  sampling,
  stageFor,
} from "../../apps/client/gallery/rendering/quality";
import { createThumbnail } from "../../apps/client/gallery/rendering/thumbnail";

const capabilities = {
  maxAnisotropy: 16,
  maxRenderTextureSize: 8192,
  maxTextureSize: 8192,
  maxCubemapTextureSize: 2048,
  maxTexturesImageUnits: 16,
  textureLOD: true,
};
const lamp = { at: [1, 2, 3], range: 3, color: 0xffa400, intensity: 30 } as const;
const panel: GalleryMesh = {
  part: "inset",
  material: "paint",
  color: [1, 1, 1],
  positions: Float32Array.of(1, 0, 0, 4, 1, 0, 1, 2, 0.7, 4, 2, 0.7, 300, 300, 300),
  indices: Uint16Array.of(0, 1, 2, 1, 3, 2),
};

describe("bounded Gallery sampling", () => {
  it("keeps one isotropic scale within edge, pixel and DPR limits for panoramas and portrait canvases", () => {
    for (const [tier, budget, ratio, anisotropy, shadow] of [
      ["eco", 1048576, 1, 2, 512],
      ["standard", 2359296, 1.7, 4, 1024],
      ["hd", 4194304, 2, 8, 2048],
    ] as const) {
      for (const w of [23, 375, 1080, 1920, 30720])
        for (const h of [12, 400, 1200, 1800, 16384])
          for (const dpr of [1, 1.5, 3]) {
            const q = sampling(tier, capabilities, w, h, dpr);
            expect(q).toMatchObject({ tier, shadow, anisotropy, probe: tier !== "eco" });
            expect(q.scale).toBeGreaterThan(0);
            expect(q.scale).toBeLessThanOrEqual(Math.min(ratio, dpr));
            expect(w * h * q.scale ** 2).toBeLessThanOrEqual(budget + 1e-6);
            expect(Math.max(w, h) * q.scale).toBeLessThanOrEqual(8192 + 1e-6);
            // Independent integer truncation of a shared pixel scale can
            // change the cross-product by at most one long-edge dimension.
            const width = Math.floor(w * q.scale),
              height = Math.floor(h * q.scale);
            expect(Math.abs(width * h - height * w)).toBeLessThanOrEqual(Math.max(w, h));
          }
    }
    expect(
      sampling(
        undefined,
        { ...capabilities, maxRenderTextureSize: 760, maxAnisotropy: 0, textureLOD: false },
        1500,
        400,
        NaN,
      ),
    ).toMatchObject({
      tier: "standard",
      shadow: 512,
      anisotropy: 1,
      probe: false,
      scale: 760 / 1500,
    });
    expect(sampling("hd", { ...capabilities, maxTexturesImageUnits: 7 }, 12, 12, 2).probe).toBe(
      false,
    );
    expect(sampling("hd", { ...capabilities, maxCubemapTextureSize: 16 }, 12, 12, 2).probe).toBe(
      false,
    );
  });
  it("charges asymmetric RGBA mip tails in both orientations", () => {
    expect(mipBytes(512, 512)).toBe(1_398_100);
    expect(mipBytes(2048, 1)).toBe(16_380);
    expect(mipBytes(1, 2048)).toBe(16_380);
    expect(mipBytes(32, 32) * 6).toBe(32_760);
  });
  it("fits the indexed silhouette at steep and negative elevation without fitting an unreferenced point or sky", () => {
    const box = measureModel({ meshes: [panel] });
    const background = { ...panel, background: true, indices: Uint16Array.of(4, 1, 2) } as const;
    for (const aspect of [0.55, 1, 16 / 9, 3.07])
      for (const pitch of [-1.2, -0.1, 0.37, 1.4])
        for (let n = 0; n < 8; n++) {
          const alpha = (Math.PI * n) / 4;
          const radius = orbitRadius(
            [{ source: background }, { source: panel }],
            box.center,
            alpha,
            Math.PI / 2 - pitch,
            0.58,
            aspect,
            0.76,
          );
          const target = Vector3.FromArray(box.center);
          const eye = target.add(
            new Vector3(
              Math.cos(pitch) * Math.cos(alpha),
              Math.sin(pitch),
              Math.cos(pitch) * Math.sin(alpha),
            ).scale(radius),
          );
          const vp = Matrix.LookAtRH(eye, target, Vector3.Up()).multiply(
            Matrix.PerspectiveFovRH(0.58, aspect, 0.001, 1000),
          );
          let fit = 0;
          for (const id of panel.indices) {
            const ndc = Vector3.TransformCoordinates(
              Vector3.FromArray(panel.positions, 3 * id),
              vp,
            );
            expect(ndc.z).toBeLessThan(1);
            expect(ndc.z).toBeGreaterThan(0);
            fit = Math.max(fit, Math.abs(ndc.x) / 0.86, Math.abs(ndc.y) / 0.76);
          }
          expect(fit).toBeCloseTo(1, 4);
        }
  });
});

describe("shared presentation admission", () => {
  it("copies small, finite data only and refuses invalid settings as a whole", () => {
    const hint = {
      profile: "interior",
      camera: [1, 1, 1, 0, 0, 0, 0.8],
      lights: [lamp, lamp],
      intensity: 1,
      floor: "none",
      elevation: 0,
    } as const;
    const projected = admittedStage({ ...hint, ...{ extra: "unknown" } });
    expect(projected).toEqual(hint);
    expect(projected?.camera).not.toBe(hint.camera);
    expect(projected?.lights?.[0]?.at).not.toBe(lamp.at);
    for (const invalid of [
      { profile: "other" },
      { floor: "glass" },
      { sky: "moon" },
      { intensity: NaN },
      { intensity: 2.1 },
      { elevation: 1.46 },
      { camera: new Array(7) },
      { camera: [1, 2, 3, 1, 2, 3, 1] },
      { camera: [1, 2, 3, 4, 5, 6, 0] },
      { lights: [lamp, lamp, lamp] },
      { lights: [{ ...lamp, at: [0, Infinity, 0] }] },
      { lights: [{ ...lamp, color: 1.2 }] },
      { lights: [{ ...lamp, range: -1 }] },
      { lights: [{ ...lamp, intensity: 1e12 }] },
    ])
      expect(admittedStage({ ...hint, ...invalid } as GalleryStage)).toBeUndefined();
  });
  it("uses trusted catalog roles only when a valid override is absent; a supplied sky always wins", () => {
    const model = { meshes: [panel] };
    const room = { category: "Modules", tags: ["interiors"] };
    expect(stageFor(model)).toEqual({ profile: "deck", floor: "matte" });
    expect(stageFor(model, room)).toEqual({ profile: "interior" });
    expect(stageFor({ ...model, stage: { profile: "deck", intensity: -1 } }, room)).toEqual({
      profile: "interior",
    });
    expect(stageFor(model, { category: "Outdoor", tags: [] })).toEqual({ profile: "landscape" });
    expect(stageFor({ ...model, stage: { profile: "orbit" } }, room)).toEqual({ profile: "orbit" });
    expect(stageFor({ ...model, presentation: "space" })).toEqual({
      profile: "orbit",
      sky: "stars",
    });
    expect(
      stageFor({
        meshes: [{ ...panel, background: true }],
        presentation: "space",
        stage: { profile: "orbit", sky: "day" },
      }),
    ).toEqual({ profile: "orbit", sky: "none" });
    expect(model).toEqual({ meshes: [panel] });
  });
  it("releases sky and real practicals on a profile or neutral transition without touching subject geometry", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const key = new DirectionalLight("Key", Vector3.Down(), scene);
      const host = contextHost(scene, key);
      host.apply({ profile: "orbit" }, false);
      expect(scene.meshes).toHaveLength(1);
      expect(scene.textures).toHaveLength(1);
      host.apply({ profile: "orbit", sky: "stars" }, false);
      expect(scene.meshes).toHaveLength(1);
      expect(scene.textures).toHaveLength(0);
      host.follow(Vector3.Up(), 1000, false);
      expect(host.stats().stageDraws).toBe(0);
      host.follow(Vector3.Up(), 1000, true);
      expect(host.stats().stageDraws).toBe(1);
      host.apply({ profile: "interior", sky: "day", lights: [lamp, lamp] }, false);
      host.light(0.5);
      expect(host.stats()).toMatchObject({
        profile: "interior",
        pointLights: 2,
        stageDraws: 1,
        probeBytes: 0,
      });
      expect(scene.lights).toHaveLength(3);
      expect(scene.lights.at(-1)?.intensity).toBe(15);
      host.apply({ profile: "orbit", sky: "none" }, false);
      expect(scene.meshes).toHaveLength(0);
      host.apply(admittedStage(), false);
      expect(host.stats()).toMatchObject({
        profile: "neutral",
        context: false,
        pointLights: 0,
        stageDraws: 0,
      });
      expect(scene.lights).toEqual([key]);
      expect(scene.imageProcessingConfiguration.toneMappingEnabled).toBe(false);
    } finally {
      engine.dispose();
    }
  });
});

describe("seamless physical-size pigment stocks", () => {
  const map: GallerySurfaceMap = {
    repeatV: true,
    grain: 0.42,
    width: 2,
    height: 2,
    rgba: Uint8Array.of(0, 255, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255),
    uv: Float32Array.of(-0.5, -2, 0.5, -2, -0.5, 2, 0.5, 2, 0, 0),
  };
  it("preserves old clamp rules and rejects ambiguous sharing or unsupported coverage", () => {
    const { width, height, rgba, uv } = map;
    const plain = { width, height, rgba, uv };
    const budget = new GallerySurfaceMapBudget();
    expect(budget.bytes(map, 5)).toBe(56);
    expect(budget.bytes({ ...map, grain: 1 }, 5)).toBe(0);
    expect(() => budget.bytes({ ...plain, uv: new Float32Array(10) }, 5)).toThrow();
    for (const invalid of [
      plain,
      { ...map, grain: -0.1 },
      { ...map, grain: 1.1 },
      { ...map, alpha: true },
      { ...map, uv: map.uv.map(() => 4097) },
    ])
      expect(() => new GallerySurfaceMapBudget().bytes(invalid, 5)).toThrow();
  });
  it("repeats in both axes of CPU thumbnails, including negative tiles", () => {
    const paint = (surfaceMap: GallerySurfaceMap) =>
      createThumbnail({ meshes: [{ ...panel, surfaceMap }] })(0, 96, 96);
    const raw = paint(map);
    const shifted = paint({ ...map, uv: map.uv.map((x) => x + 3) });
    expect(raw.some((x, i) => i % 4 === 3 && x !== 0)).toBe(true);
    expect(raw.every((x, i) => Math.abs(x - Number(shifted[i])) <= 1)).toBe(true);
  });
  it("strips the grain branch entirely in standard and economy programs", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const stock = new StockGrain(new PBRMaterial("stock", scene), 0.3, false);
      const fabric = new Microstructure(new PBRMaterial("fabric", scene), {
        kind: "weave",
        strength: 0.4,
      });
      const defines = new MaterialDefines();
      for (const full of [false, true, false, true]) {
        stock.setQuality(full);
        stock.prepareDefines(defines);
        expect(defines.SCENURGY_STOCK_HD).toBe(full);
        fabric.setQuality(full);
        fabric.prepareDefines(defines);
        expect(defines.SCENURGY_BUNDLE_HD).toBe(full);
      }
    } finally {
      engine.dispose();
    }
  });
});

describe("opt-in metric atmosphere and lights", () => {
  it("keeps ordinary landscape cards unchanged after cycling through a night scene", async () => {
    const scene = new Scene(new NullEngine());
    try {
      const { createStage } = await import("../../apps/client/gallery/rendering/stage");
      const stage = createStage(scene),
        quality = sampling("eco", capabilities, 600, 360, 1);
      const regular = { profile: "landscape" } as const;
      const sample = (data: GalleryStage) => {
        stage.environment(false, data, quality);
        stage.light("studio", 1);
        return [
          scene.fogMode,
          scene.fogDensity,
          scene.clearColor.toHexString(),
          stage.key.intensity,
          ...stage.key.direction.asArray(),
        ];
      };
      const base = sample(regular);
      const hint = { ...regular, atmosphere: { phase: 1, visibility: 5000 } };
      expect(admittedStage(hint)).toEqual(hint);
      expect(sample(hint)).not.toEqual(base);
      expect(scene.fogDensity).toBeCloseTo(0.0002, 6);
      expect(sample(regular)).toEqual(base);
      const cloudy = { ...regular, atmosphere: { phase:0, visibility:5000, cloudCover: .93 } };
      expect(admittedStage(cloudy)).toEqual(cloudy);
      expect(sample(cloudy)).not.toEqual(sample({ ...regular, atmosphere:{phase:0,visibility:5000} }));
      expect(sample(regular)).toEqual(base);
      for (const bad of [
        { cloudCover: 1.01 }, { cloudCover: -1 }, { cloudCover: NaN },
        { visibility: 0 },
        { visibility: Infinity },
        { phase: 1.05 },
        { phase: NaN },
      ]) {
        expect(
          admittedStage({ ...regular, atmosphere: { ...hint.atmosphere, ...bad } }),
        ).toBeUndefined();
      }
      expect(admittedStage({ ...hint, profile: "deck" })).toBeUndefined();
    } finally {
      scene.getEngine().dispose();
    }
  });
  it("preserves optional positive near plane only for a valid explicit camera, never shifting the view",()=>{
    const stage={profile:"landscape" as const,camera:[0,2,0,0,2,20,.9] as const};
    expect(admittedStage(stage)).toEqual(stage);
    expect(admittedStage({...stage,cameraNear:.55})).toEqual({...stage,cameraNear:.55});
    for(const n of [0,-1,NaN,21,10])expect(admittedStage({...stage,cameraNear:n})).toBeUndefined();
    expect(admittedStage({profile:"orbit",cameraNear:.2})).toBeUndefined();
  });
  it("masks only self-light, not coverage, even at zero power", () => {
    const stock = (alpha: number): GallerySurfaceMap => ({
      width: 1,
      height: 1,
      rgba: Uint8Array.of(24, 24, 24, alpha),
      uv: new Float32Array(10),
      emissionMask: true,
    });
    const shot = (alpha: number, emission: number) =>
      createThumbnail({ meshes: [{ ...panel, emission, surfaceMap: stock(alpha) }] })(0, 64, 64);
    const off = shot(0, 2),
      lit = shot(255, 2);
    expect(off).toEqual(shot(255, 0));
    expect(lit.every((n, i) => i % 4 !== 3 || n === off[i])).toBe(true);
    expect(lit.some((n, i) => n > Number(off[i]) + 128)).toBe(true);
    expect(() => new GallerySurfaceMapBudget().bytes({ ...stock(25), alpha: true }, 5)).toThrow();
  });
});
