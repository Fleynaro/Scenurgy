import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import {
  liftDefaults,
  liftFields,
  planTurboliftShaft,
  type LiftMouth,
  type LiftPlan,
  type TurboliftControls,
} from "../turbolifts/plan";

/** Express service has exactly two ends, not an ordinary lobby repeated
 * every few metres. The bank's shorter storey editor remains unchanged.
 * Rows are min, max, increment, reference value, label. Pitch controls
 * spacing, not the length of the last plate: the pattern fits the span. */
const well = {
  deckRise: [25, 96, 0.1, 45, "Floor-to-floor rise (m)"],
  panelPitch: [3.5, 8, 0.1, 4.2, "Target well course height (m)"],
  guideInset: [0.21, 0.34, 0.01, 0.3, "Guide offset / well depth"],
  lampRadius: [0.07, 0.19, 0.01, 0.14, "Round light radius (m)"],
  blueCadence: [1, 5, 1, 2, "Courses per blue locator"],
  redCadence: [1, 5, 1, 2, "Courses per red strip"],
} as const;
type WellControls = { readonly [K in keyof typeof well]: number };
/** Same handoff and car controls as the local bank, but no intermediate stops. */
export type ExpressTurboliftControls = Omit<TurboliftControls, "landingCount"> & WellControls;
const wellFields = Object.entries(well).map<GalleryField>(([key, [min, max, step, , label]]) => ({
  key,
  kind: "range",
  min,
  max,
  step,
  label,
  group: "Express shaft",
}));

/** Reserve the number of shafts a single batched provider can build even
 * at maximum rise. Cabin address fields use the same limits as the plan. */
export const expressFields: readonly GalleryField[] = [
  ...wellFields,
  ...liftFields("shaft")
    .filter((f) => f.key !== "deckRise" && f.key !== "landingCount")
    .map((f) =>
      f.kind === "range" && (f.key === "bays" || f.key === "dockedBay" || f.key === "dockedLevel")
        ? { ...f, max: f.key === "dockedLevel" ? 2 : 3 }
        : f,
    ),
];

/** Defaults keep the landing legible while allowing much darker structural
 * ribs, saturated locator glass and separate pale diffusers in the shaft. */
function defaults(): ExpressTurboliftControls {
  const { landingCount, ...bank } = liftDefaults("shaft");
  if (landingCount !== 2) throw RangeError("Expected a two-station bank template");
  return {
    ...bank,
    ...(Object.fromEntries(Object.entries(well).map(([k, r]) => [k, r[3]])) as WellControls),
    bays: 1,
    frameTint: 0x202d3c,
    panelTint: 0x536477,
    deckTint: 0x8798ab,
    statusTint: 0x387cff,
    codeTint: 0xed142e,
    lampTint: 0xf4d5a2,
    glow: 1.35,
    gloss: 0.53,
    wear: 0.48,
  };
}
export const expressDefaults = defaults();

/** A tuple guarantees a native upper handoff even with unchecked indexes.
 * Each elevation is the finished floor centre, not the mid-height of a car. */
export interface ExpressTurboliftPlan extends LiftPlan {
  readonly c: ExpressTurboliftControls & { readonly landingCount: 2 };
  readonly mouths: readonly [LiftMouth, LiftMouth];
  /** Courses fitted to the clear vertical distance including pit and crown. */
  readonly courses: number;
}

/** @param patch - Partial direct controls in metres and normalized fractions.
 * @param origin - Measured room-side lower Levels endpoint, facing out of the lobby.
 * @returns An allocation-light plan in the same frame as the infeed corridor.
 * Reject incompatible explicit requests before creating any draw buffers. */
export function planExpressTurbolift(
  patch: Partial<ExpressTurboliftControls> = {},
  origin?: Socket,
): ExpressTurboliftPlan {
  // Replaying a prior solved plan may supply the fixed count in addition
  // to the public inputs. Neither an unknown key nor a third floor is legal.
  const { deckRise, panelPitch, guideInset, lampRadius, blueCadence, redCadence, ...bank } = {
    ...expressDefaults,
    // The editor defaults aren't director constraints. Inherit the solved
    // mouth unless an explicit patch requests a conflicting cross-section.
    ...(origin
      ? { portalWidth: origin.width, portalHeight: origin.height, profile: origin.profile }
      : {}),
    landingCount: 2,
    ...patch,
  };
  if (bank.landingCount !== 2 || bank.bays > 3)
    throw RangeError("Express lift requires two stops and one to three wells");
  checkedGalleryValues(
    { fields: wellFields },
    { deckRise, panelPitch, guideInset, lampRadius, blueCadence, redCadence },
  );
  // The local builder solves every independent cross-section dimension,
  // door state, datum and attachment. Only its relative upper translation
  // changes; no vertices, car or doorway are scaled with the interdeck gap.
  const seed = planTurboliftShaft(bank, origin);
  const top = seed.mouths[1];
  if (!top) throw RangeError("Missing upper landing template");
  const lower = seed.entry;
  const [x, y, z] = lower.socket.at;
  const socket: Socket = { ...top.socket, at: [x, y + deckRise, z] };
  const upper = { socket, port: passageAttachment(top.port.part, top.port.id, socket) };
  const crown = seed.crown + (deckRise - seed.c.deckRise);
  const [xMax, , zMax] = seed.bounds.max;
  return {
    ...seed,
    c: {
      ...seed.c,
      landingCount: 2,
      deckRise,
      panelPitch,
      guideInset,
      lampRadius,
      blueCadence,
      redCadence,
    },
    mouths: [lower, upper],
    bays: seed.bays.map((b) => (b.level === 1 ? b : { ...b, floor: deckRise })),
    bounds: { min: seed.bounds.min, max: [xMax, y + crown, zMax] },
    crown,
    courses: Math.round((crown - seed.sill) / panelPitch),
  };
}
