import type {
  FractureComponent,
  GalleryMesh,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";

type Surface = NonNullable<GalleryMesh["surfaces"]>[number];
const bark = parseLocalId("bark", "/nature/trees/fracture");
const fibre = [0.74, 0.54, 0.33] as const;

/** @param part - Wood occupying actual below-ground triangles.
 * @returns A load witness, never a source of impulse, debris or new sections. */
function foundation(part: string): FractureComponent {
  return {
    part,
    structure: "root",
    fixed: true,
    toughness: 1,
    thickness: 0,
    roughness: 0,
    coreKind: "wood",
  };
}

/** @param m - One actual tree draw. @param base - Soil height in model space.
 * @returns Exact three-index runs. The grown stem has a ring below ground.
 * Split ownership, NOT geometry. Even a hit close to the ground should leave
 * the stump here, not pin the larger mass of stem above the break. */
function collar(m: GalleryMesh, base: number) {
  const ranges: Surface[] = [];
  const y = (i: number) => Number(m.positions[3 * Number(m.indices[i]) + 1]);
  for (const surface of m.surfaces ?? [
    { part: m.part, slot: bark, firstIndex: 0, indexCount: m.indices.length },
  ]) {
    const { part, slot, firstIndex, indexCount } = surface;
    if (part !== "stem" && part !== "hollow" && !part.startsWith("root-")) {
      ranges.push(surface);
      continue;
    }
    const end = firstIndex + indexCount;
    let start = firstIndex,
      owner = part;
    for (let i = firstIndex; i < end; i += 3) {
      // Test all corners: a triangle spanning the soil line still belongs
      // to the exposed wood. Do not immobilize a whole coarse side panel.
      const selected = Math.max(y(i), y(i + 1), y(i + 2)) <= base ? part + "-base" : part;
      if (selected === owner) continue;
      if (i > start) ranges.push({ part: owner, slot, firstIndex: start, indexCount: i - start });
      start = i;
      owner = selected;
    }
    ranges.push({ part: owner, slot, firstIndex: start, indexCount: end - start });
  }
  return { ...m, surfaces: ranges };
}

/** @param part - Original occurrence key from walkTree.
 * @param gauge - Reference stem radius in metres.
 * @returns Individual wood carriers, thin green sprays and named supports.
 * Fans must never weld neighbouring branches together via crossing alpha
 * cards. Likewise a hollow is a recessed stem surface, not a floating decal. */
function tissue(part: string, gauge: number): FractureComponent {
  if (part.endsWith("-base")) return foundation(part);
  const twig = part.endsWith("-twig");
  if (twig || part.endsWith("-fan")) {
    const parent = part.slice(0, part.lastIndexOf("-"));
    return {
      part,
      structure: "trim",
      supports: [parent],
      toughness: twig ? 0.29 : 0.12,
      thickness: gauge * (twig ? 0.065 : 0.012),
      breakaway: true,
      roughness: 0.96,
      ...(twig
        ? { coreKind: "wood" as const, coreColor: fibre }
        : { coreColor: [0.32, 0.43, 0.15] as const }),
    };
  }
  const bole = part === "stem" || part === "hollow";
  const root = part.startsWith("root-");
  if (!bole && !root && !part.startsWith("limb-"))
    throw Error("Unclassified tree surface: " + part);
  // Only trunks present opposing circumferential skins at every level.
  // Distant limbs are *ribbons*: cut edges are wood, not a phantom volume.
  return {
    part,
    structure: "carrier",
    coreKind: "wood",
    coreColor: fibre,
    ...(bole && { solid: true }),
    toughness: root ? 0.77 : bole ? 0.58 : 0.38,
    thickness: gauge * (bole ? 0.55 : root ? 0.25 : 0.12),
    roughness: 0.89,
  };
}

/** @param model - One real LOD including its original alpha chart and UVs.
 * @param controls - Shape before the gallery-only opt-in switch.
 * @returns Grounded, independently destructible tree stock. */
export function treeDamage(model: GalleryModel, controls: GalleryValues): GalleryModel {
  const components = new Map<string, FractureComponent>();
  const gauge = Number(controls.trunkRadius);
  // The radius remains manageable on a very tall sapling; a squat baobab
  // needs a bigger brush than its short height alone would suggest.
  const height = Number(controls.height);
  const scale = Math.max(11 * gauge, Math.min(height, 26 * gauge));
  const meshes = model.meshes.map((m) => {
    const tagged = collar(m, 0);
    for (const { part } of tagged.surfaces) {
      if (!components.has(part)) components.set(part, tissue(part, gauge));
    }
    return tagged;
  });
  return {
    ...model,
    meshes,
    fracture: {
      body: "anchored",
      components: [...components.values()],
      scale,
      section: { pitch: gauge * 0.65 },
    },
  };
}
