import { interiorStage } from "../../shared/interior-stage";
import {
  checkedGalleryValues,
  type AssetConstruction,
  type GalleryBuilder,
  type GalleryPreset,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { liftId, liftKey } from "./identity";
import {
  liftFields,
  liftDefaults,
  planLift,
  type LiftLod,
  type ModuleKind,
  type TurboliftControls,
} from "./plan";
import { LiftStock, centre } from "./stock";
import { cabin } from "./cabin";
import { landing } from "./landing";
import { shaft } from "./shaft";
import { sealedLiftModel } from "./motion";
export { turboliftSymbols } from "./identity";
export {
  planTurboliftLobby,
  planTurboliftShaft,
  planTurboliftCabin,
  liftDefaults,
  liftFields,
  type TurboliftControls,
  type LiftLod,
  type LiftPlan,
  type LiftBay,
  type LiftMouth,
} from "./plan";

/** Budgets cover five wells × three stations, not just the reference bank.
 * Worst case storage is three independent XYZ/normal tuples and 16-bit
 * indices per triangle. A car is generated only where actually docked. */
export const turboliftBudget = { maxTriangles: 84000, maxBytes: 6800000, maxRecords: 8192 };
async function render(
  kind: ModuleKind,
  lod: LiftLod,
  patch: Partial<TurboliftControls>,
  origin?: Socket,
) {
  const plan = planLift(kind, { ...patch, lod }, origin),
    kit = new LiftStock(plan, lod);
  const result = kit.render(() => {
    if (kind === "cabin") {
      const b = plan.bays[0];
      if (!b) throw RangeError("Missing cabin");
      kit.ownerPart("landing.1", "landing");
      kit.ownerPart(b.id, "lift");
      cabin(kit, b, plan.entry.socket, 0);
    } else {
      for (let i = 0; i < plan.mouths.length; i++) landing(kit, i);
      shaft(kit);
    }
  });
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", result.contact)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  const attachments = plan.mouths.map((m) => m.port),
    exact = Array.from(kit.visible, (s) => liftId(s));
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: kit.parts,
    slots: kit.slots,
    attachments,
    bounds: plan.bounds,
    body: { kind: "static" },
    supports: [],
    fracture: { kind: "none", reason: liftKey("static") },
    colliders: [
      {
        id: liftId("lift.structural"),
        response: "solid",
        part: liftId("lift"),
        shape: { kind: "mesh", digest },
        pose: centre,
      },
    ],
    lods: [0, 0.065, 0.16].map((deviation, level) => ({
      level,
      deviation,
      maxBytes: turboliftBudget.maxBytes,
      maxTriangles: turboliftBudget.maxTriangles,
      exactParts: lod === level ? exact : [],
      ports: attachments.map((a) => a.id),
    })),
  };
  let triangles = 0,
    bytes = 0;
  for (const m of result.complete) {
    triangles += m.indices.length / 3;
    bytes += m.indices.byteLength + m.positions.byteLength + (m.normals?.byteLength ?? 0);
  }
  if (
    bytes > turboliftBudget.maxBytes ||
    triangles > turboliftBudget.maxTriangles ||
    kit.parts.length + kit.slots.length + attachments.length > turboliftBudget.maxRecords
  )
    throw RangeError("Turbolift budget exhausted");
  return {
    ...plan,
    ...result,
    construction,
    facts: {
      LOD: lod,
      "Levels entries": plan.mouths.length,
      "Open bays": plan.bays.filter((b) => b.open).length,
      "Sealed bays": plan.bays.filter((b) => !b.open).length,
      "Intact triangles": triangles,
      "Intact bytes": bytes,
      "Contact triangles": result.contact.length / 9,
      "Full draws": result.complete.length,
      "Semantic parts": kit.parts.length,
      Inspection: plan.c.cutaway ? "Cutaway" : "Intact",
      Motion: "Static",
    },
  };
}
/** @param origin - Optional solved room-side run endpoint at floor level.
 * @returns Full physical output even when the inspector requests a cutaway. */
export const buildTurboliftLobby = (
  lod: LiftLod = 0,
  overrides: Partial<TurboliftControls> = {},
  origin?: Socket,
) => render("lobby", lod, overrides, origin);
export const buildTurboliftCabin = (
  lod: LiftLod = 0,
  overrides: Partial<TurboliftControls> = {},
  origin?: Socket,
) => render("cabin", lod, overrides, origin);
export const buildTurboliftShaft = (
  lod: LiftLod = 0,
  overrides: Partial<TurboliftControls> = {},
  origin?: Socket,
) => render("shaft", lod, overrides, origin);

/** Three cards share the same independent controls and geometry, but only
 * show relevant inputs. Presets are editable data, never style branches. */
function card(
  kind: ModuleKind,
  name: string,
  description: string,
  examples: readonly (readonly [string, string, Partial<TurboliftControls>])[],
): GalleryBuilder {
  const fields = liftFields(kind);
  const presets = examples.map<GalleryPreset>(([title, detail, patch]) => {
    const full: GalleryValues = { ...liftDefaults(kind), cutaway: true, ...patch };
    const values = checkedGalleryValues(
      { fields },
      Object.fromEntries(fields.map((f) => [f.key, full[f.key]])),
    );
    return { name: title, description: detail, values };
  });
  return {
    id: "invisible-hand-turbolift-" + kind,
    name,
    description,
    category: "Levels",
    tags: ["Star Wars", "Invisible Hand", "Turbolift", "Lift", "Interior", "Passage"],
    heavy: kind !== "cabin",
    ...(kind === "lobby" && { previewImage: new URL("./lobby.jpg", import.meta.url).href }),
    ...(kind === "shaft" && { previewImage: new URL("./shaft.jpg", import.meta.url).href }),
    fields,
    presets,
    async build(input) {
      const patch = checkedGalleryValues({ fields }, input) as Partial<TurboliftControls>;
      const installed = await render(kind, patch.lod as LiftLod, patch);
      const { meshes, facts, c, half, height } = installed;
      const depth = kind === "cabin" ? c.carDepth : c.lobbyDepth;
      const preview = {
        meshes,
        facts,
        stage: interiorStage({
          width: half * 2,
          height,
          depth,
          center: [0, 0, -depth / 2],
          heading: Math.PI,
          tint: c.lampTint,
          glow: c.glow,
          cutaway: c.cutaway,
        }),
      };
      return kind === "shaft" ? sealedLiftModel(installed, preview, "Service turbolift") : preview;
    },
  };
}
export const turboliftGallery: readonly GalleryBuilder[] = [
  card(
    "lobby",
    "Invisible Hand · Turbolift Lobby",
    "Modular landing, closed hatches and a walkable docked car.",
    [
      ["Three-bay landing", "Rightmost car docked, other bays shut.", {}],
      [
        "After hours",
        "No docked cabin, every hatch physically sealed.",
        { bays: 4, dockedBay: 0, wear: 0.76, lampTint: 0xed8448, glow: 0.55 },
      ],
      [
        "Transfer vestibule",
        "A single bay with a wide round incoming Levels passage.",
        {
          bays: 1,
          profile: "round",
          portalWidth: 5.2,
          doorWidth: 3.2,
          lobbyDepth: 5.4,
          statusTint: 0x81fcbb,
        },
      ],
    ],
  ),
  card(
    "cabin",
    "Invisible Hand · Turbolift Cabin",
    "Walk-in car with slatted lights, destination legends and a lit ceiling oval.",
    [
      ["Level 1", "Three luminous rows per wall and twin control strips.", {}],
      [
        "Cargo car",
        "Deep car, wide opening, cool white bulkheads.",
        {
          portalWidth: 4.2,
          carDepth: 6.4,
          portalHeight: 3.4,
          rows: 4,
          slats: 3,
          panelTint: 0x96a8b2,
          lampTint: 0xc5f1ff,
          ringScale: 0.9,
        },
      ],
      [
        "Service car",
        "Tight chamfer-profile car with a single lamp band.",
        {
          profile: "chamfer",
          portalWidth: 2,
          portalHeight: 2.35,
          carDepth: 3.5,
          wear: 0.86,
          rows: 1,
          legends: false,
        },
      ],
    ],
  ),
  card(
    "shaft",
    "Invisible Hand · Turbolift Shaft",
    "Continuous wells, separate storey entrances and optional travel with sealed doors.",
    [
      [
        "Two landings",
        "Vertically aligned openings at two deck heights.",
        { bays: 2, dockedLevel: 2 },
      ],
      [
        "Three stations",
        "A car waiting on the middle deck.",
        { landingCount: 3, bays: 1, deckRise: 8.6, dockedLevel: 2, tail: 5, wear: 0.52 },
      ],
      [
        "Sealed three-stop travel",
        "Parked in the centre of three sealed stops. Operate the retained service car in the inspector.",
        { landingCount: 3, dockedLevel: 2, dockedOpen: false },
      ],
      [
        "Sealed bank",
        "Multiple shafts with closed landing doors.",
        { bays: 3, dockedBay: 0, deckRise: 13, glow: 0.65 },
      ],
    ],
  ),
];
