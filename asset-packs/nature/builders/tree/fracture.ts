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

/** @param part - Soil or wood occupying actual below-ground triangles.
 * @param soil - The scatter preview owns a ground tile as well as trees.
 * @returns A load witness, never a source of impulse, debris or new sections. */
function foundation(part: string, soil = false): FractureComponent {
  return {
    part,
    structure: "root",
    fixed: true,
    toughness: 1,
    thickness: 0,
    roughness: 0,
    coreKind: soil ? "masonry" : "wood",
  };
}

/** @param m - One actual tree draw. @param base - Soil height in model space.
 * @returns Exact three-index runs. The grown stem has a ring below ground;
 * the coarse evergreen instead has alternating bottom caps and side faces.
 * Split ownership, NOT geometry. Even a hit close to the ground should leave
 * the stump here, not pin the larger mass of stem above the break. */
function collar(m: GalleryMesh, base: number) {
  const ranges: Surface[] = [];
  const y = (i: number) => Number(m.positions[3 * Number(m.indices[i]) + 1]);
  for (const surface of m.surfaces ?? [
    { part: m.part, slot: bark, firstIndex: 0, indexCount: m.indices.length },
  ]) {
    const { part, slot, firstIndex, indexCount } = surface;
    if (
      part !== "stem" &&
      part !== "hollow" &&
      !part.startsWith("trunk") &&
      !part.startsWith("root-")
    ) {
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

/** @param part - Original occurrence key from walkTree or treeMeshes.
 * @param gauge - Reference stem radius in metres.
 * @returns Individual wood carriers, thin green sprays and named supports.
 * Fans must never weld neighbouring branches together via crossing alpha
 * cards. Likewise a hollow is a recessed stem surface, not a floating decal. */
function tissue(part: string, gauge: number): FractureComponent {
  if (part.endsWith("-base")) return foundation(part);
  const crown = part.startsWith("crown");
  const twig = part.endsWith("-twig");
  if (crown || twig || part.endsWith("-fan")) {
    const parent = crown ? part.replace("crown", "trunk") : part.slice(0, part.lastIndexOf("-"));
    return {
      part,
      structure: "trim",
      supports: [parent],
      ...(crown && { contactMount: true as const }),
      toughness: twig ? 0.29 : 0.12,
      thickness: gauge * (twig ? 0.065 : 0.012),
      breakaway: true,
      roughness: 0.96,
      ...(twig
        ? { coreKind: "wood" as const, coreColor: fibre }
        : { coreColor: [0.32, 0.43, 0.15] as const }),
    };
  }
  const bole = part === "stem" || part === "hollow" || part.startsWith("trunk");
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
 * @returns Grounded stock. Do not scale the contact radius by the whole
 * scatter tile: a tree keeps its response as more neighbours are planted. */
export function treeDamage(model: GalleryModel, controls: GalleryValues): GalleryModel {
  const components = new Map<string, FractureComponent>();
  const gauge = Number(controls.trunkRadius ?? controls.trunk ?? 0.55);
  // The radius remains manageable on a very tall sapling; a squat baobab
  // needs a bigger brush than its short height alone would suggest.
  const height = Number(controls.height ?? 8);
  const scale = Math.max(11 * gauge, Math.min(height, 26 * gauge));
  const meshes = model.meshes.map((m) => {
    if (m.material === "forest floor") {
      components.set(m.part, foundation(m.part, true));
      return m;
    }
    let base = 0;
    if (m.material === "bark") {
      base = Infinity;
      for (let i = 1; i < m.positions.length; i += 3) base = Math.min(base, Number(m.positions[i]));
    }
    const tagged = m.material === "needles" ? m : collar(m, base);
    for (const { part } of tagged.surfaces ?? [tagged]) {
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
