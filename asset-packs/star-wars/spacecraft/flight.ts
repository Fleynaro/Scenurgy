import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryEmissionControl,
  type GalleryGeometryQuality,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { finishInspection } from "../shared/finish";
import { airframe } from "./shared/fracture/card";
import { liveSpacecraft } from "./shared/systems";
import { astromechDefaults } from "./shared/astromech-well";
import { flightDrawing } from "./flight-catalog";
import { handHangarFrame } from "./ships/invisible-hand/hangar-frame";
import { projectFixtures, type FlightFixture } from "./shared/flight-fixtures";
export type { FlightFixture } from "./shared/flight-fixtures";
import { projectedFlashes } from "./shared/flight-flashes";
import { projectExhausts, type FlightExhaust } from "./shared/flight-exhausts";
export { retainedFlightDrives, type FlightExhaust } from "./shared/flight-exhausts";
import type { ExhaustShape, FlightGroup } from "./shared/flight-contract";
export type { FlightGroup } from "./shared/flight-contract";
import { surveyFlight, type FlightBounds } from "./shared/flight-survey";
import type { FlightProfile, PilotStation } from "./shared/flight-contract";
export type { FlightBounds } from "./shared/flight-survey";
export {
  flightProfiles,
  supportsFlight,
  type FlightEmission,
  type FlightProfile,
  type PilotStation,
} from "./flight-catalog";

/** Controls overlay a named Models preset or an authored departure. */
export interface FlightOptions {
  readonly preset?: string;
  readonly values?: GalleryValues;
  readonly lod?: "near" | "mid" | "far";
  readonly geometry?: GalleryGeometryQuality;
  readonly damage?: boolean;
  /** Only the occupied local pilot requests an installed station. An explicit Models setting wins. */
  readonly occupiedCockpit?: boolean;
}
/** All locations refer to the same raw builder frame. A host that chooses to
 * fly around the box centre must also subtract it from the eye and seat. */
export interface FlightAsset extends FlightBounds {
  /** Optional, semantic and immutable. Mutable scores belong to each game piece. */
  readonly fixtures?: readonly FlightFixture[];
  /** Openings in this exact build, independent of render distance. */
  readonly boarding?: readonly ReturnType<typeof handHangarFrame>[];
  readonly groups: readonly FlightGroup[];
  readonly profile: FlightProfile;
  readonly model: GalleryModel;
  readonly pilot?: PilotStation;
  readonly exhausts: readonly FlightExhaust[];
  readonly engines: readonly GalleryEmissionControl[];
  /** Exact authored profile for rebuilding surviving outlets after a cut. */
  readonly exhaustShape?: ExhaustShape;
  readonly hits: readonly FlightBounds[];
}
/** @param id - Bare builder ID, not a module path.
 * @returns The same source, finishes, fracture and authored circuits as
 * Models, without the Models-only plinth/camera decorator or level registry. */
export async function flightCard(id: string): Promise<GalleryBuilder | undefined> {
  const drawing = flightDrawing(id);
  if (!drawing) return;
  const raw = await drawing.load();
  if (raw.id !== id) throw Error("Flight registration drift: " + id);
  return finishInspection(
    drawing.frame === "venator" ? liveSpacecraft(raw, drawing.frame) : airframe(raw, drawing.frame),
  );
}

/** Select a valid flight recipe. An explicit preset is never silently
 * replaced by the nearest-looking choice. An opened inspection, including
 * hidden fields, gets exactly the same admission as the Models editor. */
function settings(card: GalleryBuilder, options: FlightOptions, departure?: GalleryValues) {
  const source =
    options.preset === undefined
      ? card.presets[0]
      : card.presets.find((p) => p.name === options.preset);
  if (!source) throw RangeError("Unknown flight preset for " + card.id);
  const base = checkedGalleryValues(card, {
    ...source.values,
    ...(options.preset === undefined && departure),
    ...(options.occupiedCockpit && options.lod === "near" && card.fields.some(f => f.key === "detailedCockpit" && f.kind === "toggle") && { detailedCockpit:true }),
    ...options.values,
  });
  const lod = options.lod ?? "near";
  const ordinal = ["near", "mid", "far"].indexOf(lod);
  if (ordinal < 0) throw RangeError("Invalid flight distance");
  if (options.damage !== undefined && typeof options.damage !== "boolean")
    throw TypeError("Invalid inspection mode");
  return checkedGalleryValues(card, {
    ...base,
    lod: typeof base.lod === "number" ? ordinal : lod,
    destructible: options.damage ?? false,
  });
}

/** The cockpit consumes only the parent drawing's fields. Gallery view
 * switches and an optional droid have independent admission and pose data. */
function cabinControls(values: GalleryValues): GalleryValues {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([k]) =>
        k !== "seed" &&
        k !== "view" &&
        k !== "destructible" &&
        k !== "lod" &&
        !Object.hasOwn(astromechDefaults, k),
    ),
  );
}

/** @param id - Bare Gallery ID. @param options - Bounded observer choices.
 * @returns One real builder result; at most sixteen conservative contact
 * regions and no phantom first person stations on unfurnished drawings. */
export async function buildFlight(id: string, options: FlightOptions = {}): Promise<FlightAsset> {
  const drawing = flightDrawing(id),
    card = await flightCard(id);
  if (!drawing || !card) throw RangeError("Unknown flight hull: " + id);
  const geometryQuality = options.geometry ?? "standard";
  if (!["eco", "standard", "high", "ultra"].includes(geometryQuality))
    throw RangeError("Invalid flight geometry");
  // Old integrations may still supply a retired Models camera key. Remove it
  // before admitting the actual build recipe, not after validating new fields.
  const legacy = drawing.frame === "hand" && options.values;
  const withoutCamera = legacy && Object.fromEntries(
    Object.entries(legacy).filter(([key]) => key !== "interiorView"),
  );
  const requested = settings(card, withoutCamera ? { ...options, values: withoutCamera } : options, drawing.departure);
  // Camera preferences from Models do not own a flight camera. The complete
  // installed geometry is identical regardless of the pose used to inspect it.
  const values = drawing.frame === "hand"
    ? { ...requested, interiorView: "exterior" as const }
    : requested;
  const model = await (card.buildGeometry
    ? card.buildGeometry(values, { geometryQuality })
    : card.build(values));
  const { center, half, hits, occupied, floor, toeStop } = surveyFlight(
    model.meshes,
    drawing.cabin,
  );
  const pilot =
    drawing.cabin && occupied ? await drawing.cabin.locate(cabinControls(values)) : undefined;
  // Do not couple cockpit instruments, service panels or navigation lamps
  // to the throttle. Dormant or absent circuits produce no substitute mesh.
  const engines =
    model.emissionControls?.filter((e) => e.path?.length === 1 && e.path[0] === "engines") ?? [];
  const exhaustShape = drawing.exhaust?.(values);
  const { length, beam, bayOpening } = values;
  const boarding = drawing.frame === "hand" && typeof length === "number" &&
    typeof beam === "number" && typeof bayOpening === "number"
    ? ([-1, 1] as const).map((side) => handHangarFrame({ length, beam, bayOpening }, side))
    : undefined;
  return {
    profile: drawing.profile,
    ...(boarding && { boarding }),
    ...(drawing.fixtures && { fixtures: projectFixtures(model.meshes, await drawing.fixtures()) }),
    groups: projectedFlashes(model.meshes, drawing.flashes?.(values), drawing.profile.emission),
    model,
    center,
    half,
    hits,
    exhausts: projectExhausts(model.meshes, engines, exhaustShape),
    ...(exhaustShape && { exhaustShape }),
    engines,
    ...(pilot && {
      pilot: {
        ...pilot,
        ...(floor !== undefined && { floor }),
        ...(toeStop !== undefined && { toeStop }),
      },
    }),
  };
}
