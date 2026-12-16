import type {
  AssetConstruction,
  AttachmentPort,
  GalleryGeometryQuality,
  GalleryMesh,
  GalleryModel,
  GalleryOpticalBeam,
  GalleryTextureQuality,
  GeometryBatch,
} from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { decode, type LightsaberRecipe } from "./parameters";
import { beam } from "./glow";
import { handle } from "./handle";
import { Half, local, stock, symbol, lightsaberSymbols, type Finish } from "./stock";

/** @param hex - Packed sRGB editor value. @returns Gallery display tint. */
function rgb(hex: number): GalleryMesh["color"] {
  const c = (shift: number) => ((hex >> shift) & 255) / 255;
  return [c(16), c(8), c(0)];
}
type Paint = Pick<
  GalleryMesh,
  | "color"
  | "metallic"
  | "roughness"
  | "clearFinish"
  | "emission"
  | "opacity"
  | "frontFacesOnly"
  | "unlit"
  | "stock"
  | "stockStrength"
  | "weathering"
  | "weatheringScale"
>;
/** @param finish - Optical batch. @param p - Authored choices.
 * @param tier - Stock-detail request, never a tessellation multiplier.
 * @returns Reusable PBR stock or a translucent, self-lit optical layer. */
function paint(finish: Finish, p: LightsaberRecipe, tier: GalleryTextureQuality): Paint {
  switch (finish) {
    case "body":
    case "trim":
    case "accent":
    case "dark":
    case "grip":
    case "jewel":
    case "green": {
      const soft = finish === "grip" || finish === "dark";
      const enamel = finish === "jewel" || finish === "green";
      const sheen = p.polish * 0.01;
      return {
        color: rgb(finish === "green" ? 0x1fba68 : p[finish]),
        stock: soft ? "rubber" : enamel ? "enamel" : "metal",
        stockStrength: { eco: 0, standard: 0.18, hd: 0.32, ultra: 0.46 }[tier],
        metallic: soft ? 0.03 : enamel ? 0.2 : 0.69,
        roughness: soft
          ? 0.73 - 0.19 * sheen
          : enamel
            ? 0.3
            : 0.51 - (finish === "trim" ? 0.399 : 0.31) * sheen,
        clearFinish: soft ? 0.04 : enamel ? 0.62 : 0.09 + sheen * 0.42,
        weathering: p.wear * 0.01,
        weatheringScale: 8,
      };
    }
    default: {
      const hue = finish === "bLight" && !p.link ? p.secondColour : p.colour;
      return {
        color: rgb(hue),
        frontFacesOnly: true,
        unlit: true,
        metallic: 0,
        roughness: 1,
        emission: 0.8,
        opacity: 0.35,
      };
    }
  }
}

/** @param source - Stable section owners. @param halves - Installed halves.
 * @returns One grip pose per hand and the exposed face for detached artwork.
 * Both joint planes in assembled coordinates coincide at zero spacing. */
function withPorts(source: AssetConstruction, halves: readonly Half[]): AssetConstruction {
  const attachments: AttachmentPort[] = [];
  for (const k of halves) {
    const { p, id } = k;
    const grip =
      p.sleeve === "scroll" ? 0.415 : (p.gripAt + Math.min(80, p.gripAt + p.gripSpan)) * 0.005;
    const port = (role: "palm" | "coupler", h: number, direction: number): AttachmentPort => ({
      id: local(role + "." + id),
      part: local("saber"),
      contract: symbol(role),
      version: 1,
      required: true,
      tolerance: 0.001,
      pose: { position: [k.x(h), 0, 0], rotation: [0, direction * Math.SQRT1_2, 0, Math.SQRT1_2] },
    });
    attachments.push(port("palm", grip, k.sign));
    if (p.assembly !== "single") attachments.push(port("coupler", 0, -k.sign));
  }
  const ports = attachments.map((a) => a.id);
  return { ...source, attachments, lods: source.lods.map((l) => ({ ...l, ports })) };
}

/** @param geometry - Buffers of one level only. @param construction - Shared metadata.
 * @param p - Colours and optical controls. @param tier - Finish quality.
 * @returns Exact owners for per-triangle picking on shared material draws. */
function project(
  geometry: readonly GeometryBatch[],
  construction: AssetConstruction,
  p: LightsaberRecipe,
  tier: GalleryTextureQuality,
  optics: ReadonlyMap<Finish, GalleryOpticalBeam>,
) {
  const slots = new Map(construction.slots.map((s) => [s.id, s]));
  const types = new Map(construction.parts.map((s) => [s.id, s.type]));
  return geometry.map<GalleryMesh>((batch) => {
    const { positions, normals, indices } = batch;
    const surfaces = batch.surfaces.map((range) => {
      const slot = slots.get(range.slot);
      const partType = slot && types.get(slot.part);
      if (!slot || !partType) throw Error("Unbound lightsaber surface");
      return { ...range, part: slot.part, partType, substance: slot.substance };
    });
    const finish = batch.id.slice("saber.".length) as Finish;
    const opticalBeam = optics.get(finish);
    return {
      part: "saber",
      material: batch.id,
      positions,
      normals,
      indices,
      surfaces,
      ...paint(finish, p, tier),
      ...(opticalBeam && { opticalBeam }),
    };
  });
}

/** @param patch - Complete or partial checked controls. @param tier - Surface quality.
 * @param quality - Local radial sampling budget. @returns The same reference
 * construction, LOD buffers and visual model used by the Gallery. No rig or
 * game combat behaviour is attached to this independent decorative prop. */
export function buildLightsaber(
  patch: Partial<LightsaberRecipe> = {},
  tier: GalleryTextureQuality = "standard",
  quality: GalleryGeometryQuality = "standard",
) {
  const p = decode(patch),
    cuts = stock();
  const halves: Half[] = [],
    controls: MechanismControl[] = [];
  const optics = new Map<Finish, GalleryOpticalBeam>();
  for (const id of ["a", "b"] as const) {
    if (id === "a" ? p.assembly === "half-b" : p.assembly !== "double" && p.assembly !== "half-b")
      continue;
    const k = new Half(cuts, p, id, quality);
    halves.push(k);
    handle(k);
    const light = beam(k);
    if (light) {
      controls.push(light.control);
      optics.set(light.finish, light.optics);
    }
  }
  const level = p.lod === 2 ? 2 : p.lod === 1 ? 1 : 0;
  const construction = withPorts(cuts.describe(), halves);
  const geometry = cuts.build(level);
  const meshes = project(geometry, construction, p, tier, optics);
  // A split view is a rigid operation on just the installed stock. Never
  // attach non-rigid blade scales to a moving parent in the shared player.
  const separate = halves.length === 2 && !p.light;
  if (separate)
    controls.push({
      id: "separate",
      label: "Inspect joint",
      durationTicks: 26,
      initial: 0,
      endpointLabels: ["Rest", "Separate"],
      outputs: meshes.flatMap((g) =>
        (g.surfaces ?? []).map(({ part }) => {
          return {
            kind: "translate" as const,
            part,
            delta: [part.startsWith("saber.a.") ? -0.048 : 0.048, 0, 0] as const,
          };
        }),
      ),
    });
  const { min, max } = construction.bounds;
  const x = (min[0] + max[0]) * 0.5,
    span = max[0] - min[0] + (separate ? 0.096 : 0);
  const facts = {
    LOD: level,
    Triangles: geometry.reduce((sum, g) => sum + g.indices.length / 3, 0),
    Vertices: geometry.reduce((sum, g) => sum + g.positions.length / 3, 0),
    Bytes: geometry.reduce(
      (sum, g) => sum + g.positions.byteLength + g.indices.byteLength + g.normals.byteLength,
      0,
    ),
    Halves: halves.length,
    Blades: p.light ? halves.length : 0,
    Parts: construction.parts.length,
  };
  const model: GalleryModel = {
    meshes,
    facts,
    ...(controls.length ? { mechanisms: { schemaVersion: 1, controls } } : {}),
    stage: {
      profile: "deck",
      floor: "none",
      sky: "none",
      camera: [x + 0.089 * span, 0.24 * span, 1.35 * span, x, 0, 0, 0.57],
    },
  };
  return { construction, geometry, model, facts, symbols: lightsaberSymbols };
}
