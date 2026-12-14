import { liftStudy } from "../study";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import type { HallDetail } from "../halls/controls";
import { Stock } from "../halls/kit/stock";
import { seal } from "../halls/kit/seal";
import { liftFields, liftSettings, planTempleLift, type LiftSettings } from "./plan";
import { liftCabin, liftShaft } from "./well";
import { liftLanding } from "./lobby";
import { councilDoorMotion, councilLiftMotion } from "./motion";
export { liftFields, liftSettings, planTempleLift, liftCabin, liftShaft, liftLanding };
export type { LiftPlan, LiftStop, LiftSettings } from "./plan";
export { liftPanel, annunciator, doorLeaves } from "./fittings";

/** A static transfer. The two Levels mouths lead to separate landings;
 * do not treat them as a walkable connection or teleport the player.
 * @param lod - Resident visual detail, not a simulation state.
 * @param edits - Sparse dimensions, stop, callout and paint settings.
 * @returns Intact optics and contact, service targets and exact parking pose. */
export async function buildTempleLift(
  lod: HallDetail = 1,
  edits: Partial<LiftSettings> = {},
  galleryMotion = false,
  travelSurvey = false,
) {
  const plan = planTempleLift(lod, edits);
  const travel = galleryMotion && !plan.c.openParked;
  const w = new Stock(plan.stock, lod);
  const shaft = w.room.child("shaft", "structure");
  const stops = liftShaft(shaft, plan, travel && travelSurvey && plan.c.cutaway);
  const at = stops.find((s) => s.parked);
  if (!at) throw RangeError("Cabin requires one existing stop");
  for (const stop of stops) {
    const lobby = w.room.child(
      stop.id,
      "landing",
      [0, stop.floor, stop.side * plan.well],
      stop.side < 0 ? Math.PI : 0,
    );
    liftLanding(lobby, plan, stop, travel);
  }
  const cabin = w.room.child("cabin", "device", [0, at.floor, 0]);
  const plug = liftCabin(cabin, plan, travel);
  const room = await seal(
    w,
    stops.map((s) => s.mouth),
  );
  const mechanisms = travel
    ? councilLiftMotion(plan, room.meshes)
    : galleryMotion
      ? councilDoorMotion(plan, at, room)
      : undefined;
  return {
    ...room,
    plan,
    ...(mechanisms && { mechanisms }),
    transfer: {
      mode: "static" as const,
      stops,
      plug,
      parkedAt: at.id,
      carPose: at.receiver.pose,
    },
    facts: {
      ...room.facts,
      "Floor separation (m)": plan.c.rise,
      "Car parked": at.id,
      "Parked doors": at.closed ? "Closed" : "Open",
      Transfer: mechanisms
        ? travel
          ? "Closed-door travel (preview)"
          : "Stationary docked doors (preview)"
        : "Static",
    },
  };
}

function example(name: string, description: string, edits: Partial<LiftSettings>) {
  return { name, description, values: liftSettings(edits) };
}
export const templeLiftCard: GalleryBuilder = {
  id: "jedi-temple-lift",
  name: "Jedi Temple · Council lift",
  category: "Levels",
  heavy: true,
  description:
    "Two lobbies and one through-car in a continuous shaft. Travel between floors with both doors closed, or operate the doors of an open parked car.",
  tags: ["Jedi Temple", "Coruscant", "lift", "turbolift", "shaft", "Levels"],
  fields: liftFields,
  presets: [
    example("Council lift", "A cutaway through-car with independent closed-door travel.", {
      cutaway: true,
      openParked: false,
    }),
    example("Reading gallery", "Car parked at a low upper gallery with copper accents.", {
      rise: 9.6,
      landing: 2,
      width: 7.2,
      depth: 4.6,
      wall: 0x987359,
      fabric: 0x842a1d,
      cutaway: true,
    }),
    example("Sealed tower", "Tall enclosed shaft, doors shut at both stops.", {
      rise: 24,
      openParked: false,
      wall: 0xb2b4be,
      stone: 0x413842,
      softLight: 0x8fd8ff,
      bands: 13,
      cutaway: false,
    }),
  ],
  presetSheet: { url: new URL("./presets.jpg", import.meta.url).href, columns: 3, aspect: 16 / 9 },
  async build(values) {
    const s = checkedGalleryValues({ fields: liftFields }, values) as LiftSettings;
    const { meshes, facts, plan, mechanisms } = await buildTempleLift(
      s.lod as HallDetail,
      s,
      true,
      true,
    );
    return {
      meshes,
      facts,
      stage: liftStudy(plan, !!mechanisms && !plan.c.openParked),
      ...(mechanisms && { mechanisms }),
    };
  },
};
export function jediLiftCards(manifest: { readonly namespace: string; readonly version: string }) {
  if (!manifest.namespace || !manifest.version) throw RangeError("Missing Temple pack identity");
  return [templeLiftCard];
}
