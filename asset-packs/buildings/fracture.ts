import type { FractureComponent, FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Draft, Finish, Shape } from "./houses/draft";

type Response = Pick<
  FractureComponent,
  "coreKind" | "coreColor" | "roughness" | "thickness" | "toughness" | "breakaway"
>;

// Substrates, not façade swatches: painting pine grey must not make its
// broken section steel. All four builders already resolve this vocabulary
// in their construction survey, including automatic cladding choices.
const materials: Readonly<Record<string, Response>> = {
  wood: {
    coreKind: "wood",
    coreColor: [0.63, 0.42, 0.23],
    toughness: 0.44,
    roughness: 0.84,
    thickness: 0.14,
  },
  metal: {
    coreKind: "metal",
    coreColor: [0.37, 0.38, 0.39],
    toughness: 0.76,
    roughness: 0.45,
    thickness: 0.055,
  },
  glass: {
    coreKind: "glass",
    coreColor: [0.62, 0.79, 0.84],
    toughness: 0.08,
    roughness: 0.97,
    thickness: 0.012,
    breakaway: true,
  },
  stone: {
    coreKind: "masonry",
    coreColor: [0.52, 0.48, 0.42],
    toughness: 0.83,
    roughness: 0.79,
    thickness: 0.24,
  },
  concrete: {
    coreKind: "masonry",
    coreColor: [0.51, 0.5, 0.47],
    toughness: 0.72,
    roughness: 0.88,
    thickness: 0.21,
  },
  brick: {
    coreKind: "masonry",
    coreColor: [0.64, 0.37, 0.26],
    toughness: 0.51,
    roughness: 0.9,
    thickness: 0.18,
  },
  plaster: {
    coreKind: "masonry",
    coreColor: [0.74, 0.68, 0.6],
    toughness: 0.32,
    roughness: 0.73,
    thickness: 0.09,
  },
  ceramic: {
    coreKind: "masonry",
    coreColor: [0.61, 0.44, 0.32],
    toughness: 0.24,
    roughness: 0.72,
    thickness: 0.034,
  },
  diffuser: {
    coreKind: "polymer",
    coreColor: [0.64, 0.64, 0.58],
    toughness: 0.15,
    roughness: 0.66,
    thickness: 0.021,
    breakaway: true,
  },
  weatheredStock: {
    coreKind: "masonry",
    coreColor: [0.44, 0.4, 0.34],
    toughness: 0.26,
    roughness: 0.93,
    thickness: 0.04,
  },
};

// Only real foundation stock touching grade is immovable. Never promote a
// wall which happens to reach the pavement, a porch leaf or an upper-storey
// slab to an anchor. Mixed-finish slabs share the same bearing at their rim.
const bases = new Set([
  "Foundation",
  "Footing",
  "FloorSlab",
  "WingSlab",
  "LinkDeck",
  "BridgeDeck",
  "Deck",
]);
const bearing = new Set([
  ...bases,
  "ExteriorWall",
  "Column",
  "WallPier",
  "Spandrel",
  "Lintel",
  "WallPlate",
  "Partition",
  "DoorJamb",
  "DoorLintel",
  "VerticalStud",
  "TieBeam",
  "CornerPost",
  "Buttress",
  "Pier",
  "LinkPost",
  "LinkTruss",
  "TowerLeg",
  "PipeBent",
  "Truss",
  "Rafter",
  "HipRafter",
  "RoofDeck",
  "RoofPlane",
  "GableWall",
  "RoofRib",
  "ShedRoof",
  "StairLanding",
  "StairTread",
  "Joist",
  "VaultPanel",
  "VaultEnd",
  "DomeGore",
  "Parapet",
  "TerraceDeck",
]);
const facings = new Set<Finish>(["glass", "light", "worn", "tile", "brick", "accent"]);

/** @param shape - Surveyed stock in building coordinates. @returns True
 * only for horizontal slab stock sitting at the local site datum. Polygonal
 * foundation plates are emitted face by face; bottom or cap is sufficient. */
function onGrade(shape: Shape) {
  if (!bases.has(shape.type) || shape.options.rotateX || shape.options.rotateZ) return false;
  return shape.points
    ? shape.points.some((point) => point[1] <= 1e-5)
    : shape.center[1] - shape.size[1] / 2 <= 1e-5;
}

/** @param draft - Exact schedule after inspection cut and detail culling.
 * @param substances - Provider-resolved substrates, not RGB or style labels.
 * @param storeyHeight - Common local scale independent of tower height.
 * @param meshes - Actual inspection batches. Split mixed-substrate owners
 * on their pre-existing semantic slots, never by vertex or draw order.
 * @returns A transfer-only recipe and inspection draws sharing their original
 * typed arrays. Off builds skip this module, with no extra World metadata. */
export function buildingDamage(
  draft: Draft,
  substances: Record<Finish, string>,
  storeyHeight: number,
  meshes: readonly GalleryMesh[],
): { meshes: readonly GalleryMesh[]; fracture: FractureRecipe } {
  const base = new Set<string>(),
    first = new Map<string, string>(),
    mixed = new Set<string>();
  for (const shape of draft.shapes) {
    if (onGrade(shape)) base.add(shape.id);
    const stock = substances[shape.finish];
    const existing = first.get(shape.id);
    if (existing && existing !== stock) mixed.add(shape.id);
    else first.set(shape.id, stock);
  }
  const profiles = new Map<string, FractureComponent>();
  for (const shape of draft.shapes) {
    // A commercial canopy may combine glass and metal trim under one
    // semantic ID. Preserve the construction's actual slot discriminator
    // only where one owner spans different substrates.
    const part = mixed.has(shape.id) ? shape.id + "." + shape.finish : shape.id;
    const response = materials[substances[shape.finish]];
    if (!response) throw Error("Unmapped architectural stock " + substances[shape.finish]);
    const previous = profiles.get(part);
    if (previous) continue;
    const gauge = shape.points ? response.thickness : Math.min(response.thickness, ...shape.size);
    // A pane may be a contact surface, but it is never a load path. Invalid
    // mounts are not invented: the runtime follows surviving mesh contacts
    // and keeps the actual release group instead of the part's name alone.
    const support = base.has(shape.id)
      ? ({ structure: "root", fixed: true } as const)
      : response.coreKind === "glass" || facings.has(shape.finish)
        ? ({ structure: "trim" } as const)
        : bearing.has(shape.type)
          ? ({ structure: "carrier" } as const)
          : {};
    profiles.set(part, { ...response, part, thickness: gauge, ...support });
  }
  return {
    meshes: mixed.size
      ? meshes.map((mesh) => {
          if (!mesh.surfaces?.some((r) => mixed.has(r.part))) return mesh;
          const surfaces = mesh.surfaces.map((r) =>
            mixed.has(r.part) ? { ...r, part: r.slot, sourcePart: r.part } : r,
          );
          return { ...mesh, surfaces };
        })
      : meshes,
    fracture: {
      scale: Math.min(24, Math.max(9, storeyHeight * 4)),
      body: "anchored",
      components: [...profiles.values()],
    },
  };
}
