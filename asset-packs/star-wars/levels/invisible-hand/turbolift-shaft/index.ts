import { interiorStage } from "../../shared/interior-stage";
import {
  checkedGalleryValues,
  type AssetConstruction,
  type GalleryBuilder,
  type GalleryPreset,
} from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { liftId } from "../turbolifts/identity";
import { landing } from "../turbolifts/landing";
import { centre, LiftStock } from "../turbolifts/stock";
import type { LiftLod } from "../turbolifts/plan";
import { expressFixed } from "./identity";
import {
  expressFields,
  expressDefaults,
  planExpressTurbolift,
  type ExpressTurboliftControls,
} from "./plan";
import { expressWells } from "./wells";
import { expressTravelModel } from "./motion";

export { expressTurboliftSymbols } from "./identity";
export {
  planExpressTurbolift,
  expressFields,
  expressDefaults,
  type ExpressTurboliftPlan,
  type ExpressTurboliftControls,
} from "./plan";

/** Applies to the intact model, even when inspecting only its inner skin. */
export const expressTurboliftBudget = { maxTriangles: 96000, maxBytes: 7200000, maxRecords: 8192 };

/** @param lod - Build just the requested representation.
 * @param patch - Independent passage, bank, shaft and finish controls.
 * @param origin - Optional solved incoming Levels room frame at the low station.
 * @returns Exactly two attachable landings, complete optical structure and
 * unindexed static contact. Presentation cuts never open a physical hatch. */
export async function buildExpressTurbolift(
  lod: LiftLod = 0,
  patch: Partial<ExpressTurboliftControls> = {},
  origin?: Socket,
) {
  const plan = planExpressTurbolift({ ...patch, lod }, origin);
  const kit = new LiftStock(plan, lod);
  const result = kit.render(() => {
    // The original lift jig owns the entire landing at either end, including
    // its clear passage, threshold, car when present, and sealed empty bay.
    landing(kit, 0);
    landing(kit, 1);
    expressWells(kit, plan);
  });
  const attachments = plan.mouths.map((m) => m.port);
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", result.contact)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  const { maxBytes, maxTriangles, maxRecords } = expressTurboliftBudget;
  const exact = Array.from(kit.visible, (id) => liftId(id));
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: kit.parts,
    slots: kit.slots,
    attachments,
    bounds: plan.bounds,
    body: { kind: "static" },
    supports: [],
    fracture: { kind: "none", reason: expressFixed },
    colliders: [
      {
        id: liftId("lift.structural"),
        part: liftId("lift"),
        response: "solid",
        pose: centre,
        shape: { kind: "mesh", digest },
      },
    ],
    // Main rails remain intact; simplified housings and slats project less
    // than 0.1 m. The far bound also covers removed service fittings.
    lods: [0, 0.1, 0.2].map((deviation, level) => ({
      level,
      deviation,
      maxBytes,
      maxTriangles,
      exactParts: level === lod ? exact : [],
      ports: attachments.map((p) => p.id),
    })),
  };
  let bytes = 0,
    triangles = 0;
  for (const draw of result.complete) {
    bytes += draw.positions.byteLength + draw.indices.byteLength + (draw.normals?.byteLength ?? 0);
    triangles += draw.indices.length / 3;
  }
  const records =
    kit.parts.length +
    kit.slots.length +
    attachments.length +
    construction.colliders.length +
    construction.lods.length;
  if (triangles > maxTriangles || bytes > maxBytes || records > maxRecords)
    throw RangeError("Express shaft construction exceeds budget");
  return {
    ...plan,
    ...result,
    construction,
    facts: {
      LOD: lod,
      "Levels entries": attachments.length,
      "Deck rise (m)": plan.c.deckRise,
      Wells: plan.c.bays,
      "Courses per well": plan.courses,
      "Open bays": plan.bays.filter((b) => b.open).length,
      "Occupied floor": plan.c.dockedBay === 0 ? "None" : plan.c.dockedLevel,
      "Intact triangles": triangles,
      "Intact bytes": bytes,
      "Contact triangles": result.contact.length / 9,
      "Full draws": result.complete.length,
      "Semantic parts": kit.parts.length,
      "Construction records": records,
      Inspection: plan.c.cutaway ? "Cutaway" : "Intact",
      Motion: "Static",
    },
  };
}

/** @param name - Browser label only. @param description - Identifying variation.
 * @param patch - Controls to change from the shared reference recipe.
 * @returns A complete, editable set rather than a hidden geometric variant. */
function preset(
  name: string,
  description: string,
  patch: Partial<ExpressTurboliftControls>,
): GalleryPreset {
  const values = checkedGalleryValues(
    { fields: expressFields },
    { ...expressDefaults, cutaway: true, ...patch },
  );
  return { name, description, values };
}
export const expressTurboliftGallery: GalleryBuilder = {
  id: "invisible-hand-express-turbolift",
  name: "Invisible Hand · Express Turbolift",
  category: "Levels",
  description: "Two attachable decks and an inspectable sealed car in a plated express well.",
  tags: ["Star Wars", "Invisible Hand", "Turbolift", "Shaft", "Lift", "Interior"],
  heavy: true,
  previewImage: new URL("./view.jpg", import.meta.url).href,
  fields: expressFields,
  presets: [
    preset("Observation tower", "Long blue-lit shaft; walk into the car on the main deck.", {}),
    preset("Upper transfer", "Two wells, one open upper car, wider round approach.", {
      deckRise: 35,
      profile: "round",
      portalWidth: 6,
      bays: 2,
      dockedLevel: 2,
      doorWidth: 3,
      carDepth: 5.8,
      guideInset: 0.24,
      statusTint: 0x31e5d8,
      panelPitch: 5.1,
    }),
    preset("Sealed travel", "Inspect the installed car travelling between two sealed stations.", {
      dockedOpen: false,
    }),
    preset("Vacant well", "Both landings sealed; alternate signal spacing.", {
      deckRise: 64,
      tail: 8,
      dockedBay: 0,
      lampRadius: 0.18,
      panelPitch: 3.5,
      blueCadence: 1,
      redCadence: 3,
      wear: 0.8,
    }),
  ],
  async build(input) {
    const patch = checkedGalleryValues(
      { fields: expressFields },
      input,
    ) as ExpressTurboliftControls;
    const model = await buildExpressTurbolift(patch.lod as LiftLod, patch);
    const { c, half, height } = model;
    return expressTravelModel(model, {
      meshes: model.meshes,
      facts: model.facts,
      stage: interiorStage({
        width: half * 2,
        height,
        depth: c.lobbyDepth,
        center: [0, c.deckRise, -c.lobbyDepth / 2],
        heading: Math.PI,
        tint: c.lampTint,
        glow: c.glow,
        cutaway: c.cutaway,
      }),
    });
  },
};
