import { fixturesFor } from "./fixtures";
import type {
  AssetConstruction,
  FractureComponent,
  GalleryMesh,
  GalleryModel,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { substrates as station } from "../death-star/station/identity";
import { coating as broadside } from "../invisible-hand/broadside-gun-deck/identity";
import { stock as bridge } from "../invisible-hand/command-bridge/identity";
import { stocks as escape } from "../invisible-hand/escape-pod-gallery/identity";
import { materials as quarters } from "../invisible-hand/generals-quarters/identity";
import { finishes as observation } from "../invisible-hand/kit/identity";
import { stock as hangar } from "../invisible-hand/main-hangar/identity";
import { paints as apron } from "../invisible-hand/main-hangar-deck/identity";
import { substances as transfer } from "../invisible-hand/transfer-corridors/identity";
import { finishes as lift } from "../invisible-hand/turbolifts/identity";
import { substrate as passage } from "../jedi-temple/corridors/identity";
import { substrates as halls } from "../jedi-temple/halls/identity";
import { stock as templeHangar } from "../jedi-temple/hangar/identity";
import { media as towers } from "../jedi-temple/towers/identity";
import { materialKinds as theed } from "../naboo/theed-palace/hangar/identity";
import { finishes as palace } from "../naboo/theed-palace/interiors/identity";
import { materials as core } from "../naboo/theed-palace/power-core/identity";
import { substance as tower } from "../venator/bridge/identity";
import { grades as deck } from "../venator/passages/identity";
import { substances as walkway } from "../walkway/identity";

// This file belongs to the optional Models projection. The physical providers
// remain authoritative for their own substrates, including when a room is
// installed under a new occurrence in another assembly. No card ID, English
// label, camera choice, outer paint colour or preset name enters this lookup.
const binding = new Map<string, string>();
function bind(prefix: string, catalog: Readonly<Record<string, string>>) {
  for (const [paint, substance] of Object.entries(catalog))
    binding.set("star-wars:" + prefix + paint, substance);
}
bind("station.finish.", station);
bind("broadside.finish.", broadside);
bind("bridgeShell.finish.", bridge);
bind("escapeGallery.finish.", escape);
bind("quarters.finish.", quarters);
bind("observation.finish.", observation);
bind("main.finish.", hangar);
bind("apron.coat.", apron);
bind("transfer.finish.", transfer);
bind("turbolift.finish.", lift);
bind("templePassage.finish.", passage);
bind("templeHall.finish.", halls);
bind("templeHangar.finish.", templeHangar);
bind("templeTower.finish.", towers);
bind("theed-", theed);
bind("interior.finish.", palace);
bind("hall.", core);
bind("venatorTower.finish.", tower);
bind("venatorDeck.finish.", deck);
bind("walkway.coat.", walkway);
// A station's window and its opaque indicators share a lens substrate.
// Only the actual pane is transparent. A projected haze is not glazing.
binding.set("star-wars:station.finish.glass", "glass");
binding.set("star-wars:station.finish.mist", "projection");

// Small embedded fittings and parked craft are not the enclosure. A fixture
// can be removed locally without perforating the actual bay behind it.
const fittings = new Set([
  "star-wars:nubian-finish-glazing",
  "star-wars:n1-coat-glass",
  "star-wars:laat-clear",
  "star-wars:laat-glass",
  "star-wars:laat-window",
  "star-wars:eta2-coat.glaze",
  "star-wars:mtt.finish.window",
  "star-wars:console.finish.glass",
  "star-wars:deckArt.finish.glass",
]);
const fabric = new Set([
  "star-wars:palace.finish.cloth",
  "star-wars:hand.finish.cushion",
  "star-wars:bridgeFit.finish.pad",
  "star-wars:eta2-coat.upholstery",
]);
const stone = new Set([
  "star-wars:palace.finish.stone",
  "star-wars:palace.terminal.stone",
  "levels:basalt",
  "levels:calcite",
]);
const minerals = new Set([
  "ashlar",
  "basalt",
  "ceramic",
  "limestone",
  "marble",
  "mineral",
  "mortar",
  "plaster",
  "slate",
  "stone",
  "travertine",
]);
const membranes = new Set(["wool", "textile", "leather", "polymer", "rubber", "elastomer"]);
const light = new Set(["diffuser", "lens", "light", "haze", "projection", "field"]);

// Metre-space lining gauges are art controls, not inferred real material
// strengths. Back only the existing facets. No implied wall across a
// threshold and no extra whole-room mesh, even at the largest layout LOD.
const response = {
  alloy: {
    coreKind: "metal",
    coreColor: [0.31, 0.34, 0.37],
    thickness: 0.16,
    recessDepth: 0.091,
    toughness: 0.71,
    roughness: 0.57,
  },
  rock: {
    coreKind: "masonry",
    coreColor: [0.57, 0.52, 0.47],
    thickness: 0.21,
    recessDepth: 0.132,
    toughness: 0.76,
    roughness: 0.88,
  },
  timber: {
    coreKind: "wood",
    coreColor: [0.55, 0.36, 0.22],
    thickness: 0.13,
    recessDepth: 0.073,
    toughness: 0.42,
    roughness: 0.74,
  },
  seal: {
    coreKind: "polymer",
    coreColor: [0.37, 0.37, 0.36],
    thickness: 0.047,
    recessDepth: 0.026,
    toughness: 0.28,
    roughness: 0.75,
  },
  pane: {
    coreKind: "glass",
    coreColor: [0.57, 0.74, 0.84],
    thickness: 0.012,
    toughness: 0.09,
    roughness: 0.96,
    breakaway: true,
  },
  lens: {
    coreKind: "polymer",
    coreColor: [0.6, 0.62, 0.64],
    thickness: 0.012,
    toughness: 0.21,
    roughness: 0.76,
    breakaway: true,
  },
  trim: {
    coreKind: "polymer",
    coreColor: [0.28, 0.26, 0.24],
    thickness: 0.027,
    toughness: 0.29,
    roughness: 0.72,
    breakaway: true,
  },
  fitting: {
    coreKind: "metal",
    coreColor: [0.32, 0.33, 0.36],
    thickness: 0.045,
    toughness: 0.55,
    roughness: 0.57,
    dent: 0.35,
  },
} as const satisfies Record<string, Omit<FractureComponent, "part">>;
type Kind = keyof typeof response;
function stock(mesh: GalleryMesh): Kind {
  const id = mesh.material,
    substrate = binding.get(id);
  if (
    substrate === "glass" ||
    substrate === "glazing" ||
    substrate === "crystal" ||
    id === "levels:glass" ||
    fittings.has(id)
  )
    return "pane";
  if (substrate === "wood") return "timber";
  if ((substrate && minerals.has(substrate)) || stone.has(id)) return "rock";
  if (substrate && membranes.has(substrate)) return "seal";
  if (fabric.has(id)) return "trim";
  if ((substrate && light.has(substrate)) || id === "levels:light" || id === "levels:diffuser")
    return "lens";
  // The Levels passage compiler shares its native paints with imported
  // corridors. Opaque architectural surfaces always retain a closed lining.
  if (substrate || id.startsWith("levels:")) return "alloy";
  return (mesh.emission ?? 0) > 0 ? "lens" : "fitting";
}
const single = parseLocalId("surface", "/level-fracture");
/** @param model - Exact visible geometry, without a second construction pass.
 * @param construction - Optional authoring tree for rooms with movable furniture.
 * @returns A room-local damage preview. Attach an optional temporary suffix
 * only on mixed-material owners. An unsuffixed glass pane would otherwise
 * inherit a frame's backing, or make the entire room behave like a pane.
 * The draw prefix, materials, surface slots and original buffers stay put. */
export function interiorProjection(
  model: GalleryModel,
  construction?: AssetConstruction,
): GalleryModel {
  const fixtures = construction && fixturesFor(construction);
  const components = new Map<string, FractureComponent>();
  const first = new Map<string, Kind>();
  const meshes = model.meshes.map((mesh) => {
    if (mesh.background) return mesh;
    const kind = stock(mesh);
    function register(id: string) {
      if (!first.has(id)) first.set(id, kind);
      const part = first.get(id) === kind ? id : id + "#" + kind;
      if (!components.has(part)) {
        const fixture = fixtures?.get(id);
        // Upholstery in a finite assembly is physical stock rather than
        // architectural trim. Real panes and emitters remain breakaway.
        const base = response[fixture && kind === "trim" ? "seal" : kind];
        if (fixture) {
          const material: { -readonly [K in keyof FractureComponent]: FractureComponent[K] } = {
            part,
            ...base,
            fixture,
          };
          delete material.recessDepth;
          components.set(part, material);
        } else components.set(part, { part, ...base });
      }
      return part;
    }
    if (!mesh.surfaces) {
      const part = register(mesh.part);
      return part === mesh.part
        ? mesh
        : {
            ...mesh,
            surfaces: [
              {
                part,
                sourcePart: mesh.part,
                slot: single,
                firstIndex: 0,
                indexCount: mesh.indices.length,
              },
            ],
          };
    }
    let ranges: (typeof mesh.surfaces)[number][] | undefined;
    for (const [index, range] of mesh.surfaces.entries()) {
      const part = register(range.part);
      if (part === range.part) continue;
      ranges ??= mesh.surfaces.slice();
      ranges[index] = { ...range, part, sourcePart: range.part };
    }
    return ranges ? { ...mesh, surfaces: ranges } : mesh;
  });
  return {
    ...model,
    meshes,
    fracture: {
      scale: 9,
      body: "anchored",
      surfaceWindows: true,
      components: [...components.values()],
    },
  };
}
