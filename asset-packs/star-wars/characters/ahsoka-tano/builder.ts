import {
  checkedGalleryValues,
  type GalleryMesh,
  type GalleryModel,
  type GalleryValues,
  type GalleryGeometryQuality,
  type GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import { Draft } from "@scenurgy/asset-sdk/skinned-mesh";
import { parseSymbol } from "@scenurgy/contracts";
import { clothes } from "./clothes";
import { portrait } from "./face";
import { defaults, fields, type Settings } from "./gallery";
import type { Chart } from "./geometry";
import { headdress } from "./headdress";
import { limbs } from "./limbs";
import { palette, pigments, unpack } from "./materials";
import { bind, crown } from "./rig";
export { ahsokaGallery } from "./gallery";

/** @param id - Character vocabulary entry. @returns Valid SDK symbol. */
const key = (id: string) => parseSymbol("characters:" + id, "/star-wars/ahsoka");

/** Each invocation allocates one draft. No mutable model, clock, textures
 * or renderer state are shared between instances or LOD requests. */
export class AhsokaBuilder {
  /** @param values - Sparse director overrides. The SDK rejects unknown keys,
   * non-finite quantities, illegal steps and invalid choices before geometry.
   * @param quality - Tessellation budget. @param texture - Material resolution.
   * @returns Standard Models transfer data with a single native rig. */
  build(
    values: GalleryValues,
    quality: GalleryGeometryQuality = "standard",
    texture: GalleryTextureQuality = "standard",
  ): GalleryModel {
    const p: Settings = {
      ...defaults,
      ...checkedGalleryValues({ fields }, { ...defaults, ...values }),
    };
    if (
      !["eco", "standard", "high", "ultra"].includes(quality) ||
      !["eco", "standard", "hd", "ultra"].includes(texture)
    )
      throw RangeError("Unsupported character quality");
    const level = p.lod === "near" ? 0 : p.lod === "mid" ? 1 : 2;
    const d = new Draft(),
      rig = bind(d, p.height),
      scale = p.height / crown;
    const chart: Chart = { p, d, level, quality };
    d.group("body", "Body", null, [0, 936, 0]);
    portrait(chart);
    headdress(chart);
    clothes(chart);
    limbs(chart);
    const owners = new Map(d.parts.map((part) => [part.id, part]));
    const swatches = new Map(Object.entries(palette(p)));
    const maps = pigments(p, texture);
    const stores = new Set<ArrayBufferLike>();
    let triangles = 0,
      visible = 0;
    const meshes = d.render(level, new AbortController().signal).map((batch): GalleryMesh => {
      const { id, positions, indices, skin, normals, colors } = batch;
      const swatch = swatches.get(id);
      if (!swatch || !skin) throw Error("Missing articulated finish " + id);
      const [rgb, substance, roughness, metallic = 0, detail] = swatch;
      const surfaceMap = maps(batch);
      // All shape equations use the same nominal millimetre space. A
      // positive uniform scale preserves both winding and unit normals.
      for (let i = 0; i < positions.length; i++) positions[i] = (positions[i] ?? 0) * scale;
      triangles += indices.length / 3;
      visible += batch.surfaces.length;
      for (const a of [
        positions,
        indices,
        normals,
        colors,
        skin.indices,
        skin.weights,
        surfaceMap?.uv,
        surfaceMap?.rgba,
      ])
        if (a) stores.add(a.buffer);
      const surfaces = batch.surfaces.map((range) => {
        const owner = owners.get(range.slot);
        if (!owner || owner.surface?.paint !== id) throw Error("Unbound part " + range.slot);
        return { ...range, part: owner.id, partType: key(owner.type), substance: key(substance) };
      });
      return {
        positions,
        normals,
        indices,
        skin,
        surfaces,
        part: id,
        material: "ahsoka." + id,
        color: unpack(rgb),
        roughness,
        metallic,
        ...(colors && { colors }),
        ...(detail && { detail }),
        ...(surfaceMap && { surfaceMap }),
      };
    });
    const bytes = [...stores].reduce((n, b) => n + b.byteLength, 0);
    return {
      meshes,
      rig,
      stage: {
        profile: "deck",
        floor: "matte",
        camera: [90 * scale, 1080 * scale, 3720 * scale, 0, 895 * scale, 0, 0.57],
      },
      cameraLocations: [
        {
          id: "three-quarter",
          label: "Three-quarter",
          description: "Full figure and stance",
          eye: [1950 * scale, 1280 * scale, 3150 * scale],
          target: [0, 892 * scale, 0],
          fov: 0.58,
          owners: ["face", "skirt"],
        },
        {
          id: "portrait",
          label: "Portrait",
          description: "Facial markings and headdress",
          eye: [0, 1580 * scale, 742 * scale],
          target: [0, 1540 * scale, 0],
          fov: 0.995,
          owners: ["face", "left.lekku", "right.lekku"],
        },
        {
          id: "profile",
          label: "Profile",
          description: "Lekku and montral silhouette",
          eye: [1060 * scale, 1550 * scale, 235 * scale],
          target: [0, 1490 * scale, 0],
          fov: 0.65,
          owners: ["left.montral", "rear.lekku"],
        },
      ],
      facts: {
        LOD: p.lod,
        "Rig joints": rig.joints.length,
        "Visible regions": visible,
        Triangles: triangles,
        Draws: meshes.length,
        "Mesh and map bytes": bytes,
      },
    };
  }
}
