import { dossierFor } from "../spacecraft/battle/ships";
import { wireServiceCircuits } from "./circuits";
import type {
  GalleryBuilder,
  GalleryBuildContext,
  GalleryMesh,
  GalleryModel,
  GalleryStock,
  GalleryTextureQuality,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { levelSubstrate } from "../levels/shared/substrates";
import { terminalFinishes } from "../levels/naboo/theed-palace/terminal-identity";
import { media as consoleStock } from "../props/console/identity";
import { substances as droid } from "../props/droids/identity";
import { substances as furniture } from "../props/invisible-hand/identity";
import { pigments as equipment } from "../props/invisible-hand/broadside-deck/identity";
import { substances as fittings } from "../props/invisible-hand/command-bridge-fittings/identity";
import { substances as pod } from "../props/invisible-hand/escape-pod-hatch/identity";
import { substances as handling } from "../props/invisible-hand/hangar-equipment/identity";
import { substances as palace } from "../props/theed-palace/identity";
import { substances as cockpit } from "../spacecraft/ships/eta-2-jedi-starfighter/identity";
import type { Finish as N1Finish } from "../spacecraft/ships/naboo-n1-starfighter/identity";
import type { Finish as RoyalFinish } from "../spacecraft/ships/naboo-royal-starship/identity";
import { substances as deckVehicle } from "./deck-vehicle/identity";

// Loose fixtures and the same fixtures installed in a room share their
// appearance IDs. Some assemblies carry only those IDs plus a slot range,
// not the child's full construction. Read the same provider dictionaries
// in either case; no parsing part names, matching model IDs or inspecting RGB.
const finishes = new Map<string, string>();
/** @param prefix - Qualified prefix of a pack-owned paint table.
 * @param table - Physical media by local finish role, not human-facing labels.
 * @returns Nothing; populate once for all occurrences of the authored stock. */
function register(prefix: string, table: Readonly<Record<string, string>>) {
  for (const [key, medium] of Object.entries(table))
    finishes.set("star-wars:" + prefix + key, medium);
}
register("console.finish.", consoleStock);
register("droid.finish.", droid);
register("hand.finish.", furniture);
register("deckArt.finish.", equipment);
register("bridgeFit.finish.", fittings);
register("escapePod.finish.", pod);
register("handling.finish.", handling);
register("palace.finish.", palace);
register("palace.terminal.", terminalFinishes);
register("eta2-coat.", { ...cockpit, enamel: "enamel", accent: "enamel", mark: "enamel" });
register("mtt.finish.", deckVehicle);
register("vulture.finish.", deckVehicle);
// These older fittings have display strings, not a material dictionary.
// Exhaustive role tables keep their optics off the brushed capture pads.
register("n1-coat-", {
  paint: "enamel",
  silver: "alloy",
  band: "bronze",
  glass: "lens",
  inset: "alloy",
  tile: "enamel",
} satisfies Record<N1Finish, string>);
register("nubian-finish-", {
  silver: "alloy",
  trim: "alloy",
  seal: "rubber",
  glazing: "lens",
  titanium: "titanium",
  joint: "alloy",
  light: "lens",
} satisfies Record<RoyalFinish, string>);
finishes.set("city.land.bronze", "bronze");
finishes.set("city.land.silver", "alloy");

// These symbols already describe the load-bearing medium on a standalone
// SDK draw. For mixed-owner batches require agreement from *all* the slots.
// Never assign another family's coating to an unknown or mixed substrate.
const structural = new Map([
  ["star-wars:alloy", "alloy"],
  ["star-wars:hand.vinyl", "vinyl"],
]);
/** @param mesh - Submitted material batch, potentially spanning many owners.
 * @returns Stock for this finish or undefined for unrecognised assemblies. */
function mediumFor(mesh: GalleryMesh) {
  const exact = finishes.get(mesh.material) ?? levelSubstrate(mesh.material);
  if (exact !== undefined) return exact;
  const id = mesh.substance ?? mesh.surfaces?.[0]?.substance;
  if (!id || mesh.surfaces?.some((s) => s.substance !== id)) return;
  return structural.get(id);
}

// Continuous processes only: floor tiles, casing seams and armour courses
// already exist in the model. Adding another joint grid here would override
// panel density, particularly on articulated doors or miniature props.
const processes: Readonly<Partial<Record<string, GalleryStock>>> = {
  alloy: "metal",
  steel: "metal",
  titanium: "metal",
  brass: "metal",
  bronze: "metal",
  plate: "metal",
  oxide: "metal",
  enamel: "enamel",
  paint: "enamel",
  ceramic: "ceramic",
  stone: "stone",
  limestone: "stone",
  basalt: "stone",
  slate: "stone",
  marble: "stone",
  travertine: "stone",
  masonry: "stone",
  mineral: "stone",
  ashlar: "stone",
  plaster: "plaster",
  mortar: "concrete",
  gasket: "rubber",
  rubber: "rubber",
  elastomer: "rubber",
  leather: "polymer",
  vinyl: "polymer",
  "hand.vinyl": "polymer",
  composite: "polymer",
  polymer: "polymer",
  wood: "timber",
};

/** @param mesh - An existing batch. UV charts, lights, optics, skin and
 * authors' individual treatments have priority, even at zero strength.
 * @returns A shallow material overlay. Keep buffers, owner ranges, lamp
 * identities and all geometry in the original transfer graph. */
export function finishDraw(mesh: GalleryMesh): GalleryMesh {
  if (
    mesh.stock !== undefined ||
    mesh.stockStrength === 0 ||
    mesh.detail ||
    mesh.unlit ||
    mesh.background ||
    mesh.skin ||
    mesh.surfaceMap ||
    mesh.scatteringShell ||
    (mesh.opacity ?? 1) !== 1 ||
    mesh.emission
  )
    return mesh;
  const medium = mediumFor(mesh);
  if (!medium) return mesh;
  if (medium === "textile" || medium === "wool")
    return { ...mesh, detail: { kind: "weave", strength: 0.48 } };
  const stock = processes[medium];
  if (!stock) return mesh;
  // Polished metal keeps its coherent highlight; a dull cast or worked
  // face carries more roll, pores or veining. Roughness is the original
  // artist control; the gain changes amplitude, never the metric grain pitch.
  const roughness = mesh.roughness ?? 0.7;
  const stockStrength = Math.min(1, 0.18 + 0.87 * roughness);
  return {
    ...mesh,
    stock,
    stockStrength,
    // Preserve existing paint wear at its previous physical frequency as a
    // separate, coarser layer. One is PanelPatina's native metre scale.
    ...(mesh.weathering && mesh.weatheringScale === undefined ? { weatheringScale: 1 } : {}),
  };
}

/** @param value - Worker result, immediately available or still preparing.
 * @returns The same synchronous/asynchronous contract, without a second build. */
function result(value: ReturnType<GalleryBuilder["build"]>) {
  const apply = (m: GalleryModel) =>
    wireServiceCircuits({ ...m, meshes: m.meshes.map(finishDraw) });
  return "then" in value ? value.then(apply) : apply(value);
}

/** @param card - Installed inspection card, after staging and optional damage.
 * @returns The same editor controls, preserving class receivers. Geometry
 * LOD never selects a shading tier. Live quality changes need no job here. */
export function finishInspection(card: GalleryBuilder): GalleryBuilder {
  const inspection = card.buildInspection?.bind(card);
  const geometry = card.buildGeometry?.bind(card);
  const lore = dossierFor(card.id);
  return {
    ...card,
    // Registration and Models share the same identity. Preserve the author's
    // feature list after the narrative description; other cards stay unchanged.
    ...(lore ? { description: lore.description + " " + card.description } : {}),
    build(values) {
      return result(card.build(values));
    },
    ...(geometry
      ? {
          buildGeometry(values: GalleryValues, context: GalleryBuildContext) {
            return result(geometry(values, context));
          },
        }
      : {}),
    ...(inspection
      ? {
          buildInspection(
            values: GalleryValues,
            quality: GalleryTextureQuality,
            context?: GalleryBuildContext,
          ) {
            return result(
              context ? inspection(values, quality, context) : inspection(values, quality),
            );
          },
        }
      : {}),
  };
}
