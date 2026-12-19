import { describe, expect, it } from "vitest";
import { previewClips } from "@scenurgy/animations-pack/clips";
import { Draft } from "@scenurgy/asset-sdk/skinned-mesh";
import { araDraft } from "@scenurgy/characters-pack/native";
import { defaults, resolveSpecies } from "@scenurgy/characters-pack/parameters";
import { bind, limb, sides, torso } from "@scenurgy/star-wars-pack/characters/ahsoka-tano/rig";

import { createHash } from "node:crypto";
import {
  availableCameraLocations,
  GallerySurfaceMapBudget,
  rigBuffers,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import { charactersManifest } from "@scenurgy/characters-pack";
import { AhsokaBuilder, ahsokaGallery } from "@scenurgy/star-wars-pack/characters/ahsoka-tano";

/** @param model - Actual Gallery projection.
 * @returns Visible owners and a byte digest covering every appearance,
 * triangle and influence. The visibility checks use the installed vocabulary. */
function audit(model: GalleryModel) {
  const hash = createHash("sha256"),
    maps = new GallerySurfaceMapBudget();
  const inventory = new Map<string, string>(charactersManifest.symbols.map((s) => [s.id, s.kind]));
  const regions = new Set<string>();
  expect(rigBuffers(model.rig, model.meshes, 8 * 1024 * 1024).size).toBeGreaterThan(0);
  let triangles = 0;
  for (const mesh of model.meshes) {
    const { positions: p, normals, indices, skin, colors, surfaceMap } = mesh;
    if (!normals || !skin || !mesh.surfaces) throw Error("Incomplete material " + mesh.material);
    maps.bytes(surfaceMap, p.length / 3);
    hash.update(JSON.stringify([mesh.color, mesh.material, mesh.surfaces]));
    for (const a of [
      p,
      normals,
      indices,
      colors,
      skin.indices,
      skin.weights,
      surfaceMap?.rgba,
      surfaceMap?.uv,
    ]) {
      if (!a) continue;
      if (a.some((v) => !Number.isFinite(v))) throw Error("Non-finite buffer in " + mesh.material);
      hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
    for (let i = 0; i < p.length; i += 3) {
      const length = Math.hypot(Number(normals[i]), Number(normals[i + 1]), Number(normals[i + 2]));
      if (Math.abs(length - 1) > 1e-5) throw Error("Invalid normal " + mesh.material);
    }
    let offset = 0;
    for (const range of mesh.surfaces) {
      if (
        regions.has(range.part) ||
        range.part !== range.slot ||
        range.firstIndex !== offset ||
        range.indexCount % 3 ||
        range.indexCount < 3
      )
        throw Error("Ambiguous semantic range " + range.part);
      if (
        inventory.get(String(range.partType)) !== "type" ||
        inventory.get(String(range.substance)) !== "value"
      )
        throw Error(
          "Unregistered character symbol " + String(range.partType) + " " + String(range.substance),
        );
      regions.add(range.part);
      offset += range.indexCount;
    }
    expect(offset).toBe(indices.length);
    expect(indices.every((v) => v * 3 < p.length)).toBe(true);
    triangles += indices.length / 3;
  }
  expect(availableCameraLocations(model).length).toBe(3);
  expect(model.facts?.Triangles).toBe(triangles);
  expect(model.meshes.length).toBeLessThanOrEqual(22);
  return { regions, digest: hash.digest("hex"), triangles };
}

describe("Ahsoka Tano in Star Wars / Characters", () => {
  const builder = new AhsokaBuilder();
  it("provides a deterministic, progressively cheaper complete character at each distance", async () => {
    expect(ahsokaGallery.category).toBe("Characters");
    let previous: ReturnType<typeof audit> | undefined;
    for (const lod of ["near", "mid", "far"] as const) {
      const model = await ahsokaGallery.build({ lod });
      const result = audit(model);
      expect(result.digest).toBe(audit(builder.build({ lod })).digest);
      expect(result.triangles).toBeLessThan({ near: 56000, mid: 24500, far: 11000 }[lod]);
      for (const name of [
        "face",
        "left.montral",
        "right.lekku",
        "rear.lekku",
        "right.eye.cornea",
        "right.mark.cheek",
        "left.arm.band.0",
        "skirt",
        "buckle",
        "left.leg.boot",
        "right.hand.Thumb",
      ])
        expect(result.regions.has(name), name).toBe(true);
      if (previous) {
        expect(result.triangles).toBeLessThan(previous.triangles * 0.7);
        expect([...result.regions].every((p) => previous?.regions.has(p))).toBe(true);
      }
      previous = result;
    }
  });
  it("separates texture quality, geometry, station choices and the rig", async () => {
    const values = {
      height: 1.93,
      montrals: 1.29,
      lekku: 0.87,
      bands: 4,
      beadwork: false,
      tunic: 0x264164,
    };
    const eco = await ahsokaGallery.buildGeometry(values, { geometryQuality: "eco" });
    const high = await ahsokaGallery.buildGeometry(values, { geometryQuality: "high" });
    const hd = await ahsokaGallery.buildInspection(values, "hd", { geometryQuality: "eco" });
    const a = audit(eco),
      b = audit(high),
      h = audit(hd);
    expect(a.regions).toEqual(b.regions);
    expect(a.triangles).toBeLessThan(b.triangles);
    expect(a.triangles).toBe(h.triangles);
    expect(a.digest).not.toBe(h.digest);
    expect(a.regions.has("left.arm.band.3")).toBe(true);
    expect(a.regions.has("circlet.stone")).toBe(false);
    expect(eco.rig).toEqual(high.rig);
    expect(eco.rig).toEqual(hd.rig);
  });
  it("rejects malformed, unsupported and off-step requests", () => {
    for (const invalid of [
      { bands: 2.51 },
      { height: 1.499 },
      { montrals: 0 },
      { skin: -1 },
      { lekku: NaN },
      { lod: "medium" },
      { beadwork: "false" },
      { other: 0 },
    ])
      expect(() => builder.build(invalid)).toThrow();
  });
});

describe("Togruta bind space", () => {
  it("matches the active Scenurgy humanoid order and uses its stock motions", () => {
    const rig = bind(new Draft(), 1.71);
    const reference = araDraft(resolveSpecies(defaults)).joints;
    expect(rig.joints.map((j) => [j.id, j.parent])).toEqual(reference.map((j) => [j.id, j.parent]));
    expect(rig.joints).toHaveLength(61);
    expect(rig.clips).toEqual(previewClips(rig.joints));
    expect(rig.clips.map((c) => c.id)).toEqual(expect.arrayContaining(["walk", "run", "nod"]));
  });
  it("scales all joints together and refuses non-physical stature", () => {
    const short = bind(new Draft(), 1.5),
      tall = bind(new Draft(), 1.95);
    for (const [i, j] of short.joints.entries())
      for (const [a, v] of j.at.entries()) expect(tall.joints[i]?.at[a]).toBeCloseTo(v * 1.3, 9);
    for (const height of [0, NaN, Infinity, 1.499, 1.96])
      expect(() => bind(new Draft(), height)).toThrow(RangeError);
  });
  it("uses a smooth partition across every hinge, including roll leaves", () => {
    const names = new Set(bind(new Draft(), 1.71).joints.map((j) => j.id));
    for (const s of sides)
      for (const weights of [
        torso,
        (y: number) => limb(s, y, true),
        (y: number) => limb(s, y, false),
      ]) {
        let previous = new Map<string, number>(),
          maxJump = 0;
        for (let y = 0; y <= 1710; y++) {
          const skin = weights(y);
          const now = typeof skin === "string" ? new Map([[skin, 1]]) : new Map(skin);
          let sum = 0;
          for (const [bone, w] of now) {
            if (!names.has(bone) || !Number.isFinite(w) || w <= 0 || w > 1)
              throw Error("Invalid influence " + bone);
            sum += w;
          }
          if (Math.abs(sum - 1) > 1e-6 || now.size > 4) throw Error("Invalid weight sum");
          if (y)
            for (const [bone, w] of previous)
              maxJump = Math.max(maxJump, Math.abs(w - (now.get(bone) ?? 0)));
          previous = now;
        }
        expect(maxJump).toBeLessThan(0.04);
      }
  });
});
