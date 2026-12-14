import type { GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import { LIMITS, validateMap } from "@scenurgy/generation-pack/authoring";
import type { WindowRequest } from "../generation/gateway";
import { visiblePages } from "../generation/window";
import { driveGame } from "./registry";
import { defaultRoadModel, roadModels, supportsDrive, type RoadModel } from "./drive-catalog";

/** A complete selection for one session. No meshes, solver state or World handles. */
export interface DriveRequest {
  readonly world: WindowRequest;
  /** Omission preserves an ordinary car launch from a world without vehicle choices. */
  readonly model?: RoadModel;
  /** Only occupied, installed seats are mounted, with a bounded rider budget. */
  readonly passengers?: number;
  readonly values: GalleryValues;
  readonly geometryQuality: GalleryGeometryQuality;
}

/** Models knows the vehicle, the vector editor knows the world. The picker
 * supplies the other half before constructing a DriveRequest. */
export type DriveSelection = Partial<DriveRequest>;

const key = "scenurgy.games.drive.v1";
const charLimit = LIMITS.sourceBytes + 64 * 1024;

/** @param value - A possible handoff record. @returns Whether it is a plain object. */
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

/** @param value - Serialized focus plus vector intent; not an already mounted scene.
 * @returns A canonical exterior document and a bounded native window. */
function windowRequest(value: unknown): WindowRequest {
  if (!object(value)) throw RangeError("Missing world selection.");
  const { center, radius, lod, hour, horizon } = value;
  if (
    !object(center) ||
    typeof center.x !== "number" ||
    typeof center.z !== "number" ||
    (radius !== 0 && radius !== 1) ||
    (lod !== 0 && lod !== 1 && lod !== 2) ||
    typeof hour !== "number" ||
    !(hour >= 0 && hour <= 24) ||
    !(horizon === undefined || horizon === 0 || horizon === 3 || horizon === 5)
  )
    throw RangeError("Invalid driving window.");
  const page = { x: center.x, z: center.z };
  visiblePages(page, radius);
  const { map, issues } = validateMap(value.map);
  if (!map) throw RangeError(issues[0]?.message ?? "Invalid vector map.");
  if (map.mode !== "exterior") throw RangeError("Choose an exterior world for driving.");
  return { map, center: page, radius, lod, hour, ...(horizon === undefined ? {} : { horizon }) };
}

/** @param fields - Untrusted scalar bag. @returns Plain data only. The game's
 * installed card must still validate field names, domains and combinations.
 * Importing that card here would put the vehicles pack in the editor graph. */
function vehicleValues(fields: unknown): GalleryValues {
  if (!object(fields)) throw RangeError("Missing vehicle settings.");
  const entries = Object.entries(fields);
  if (!entries.length || entries.length > 1024) throw RangeError("Invalid vehicle setting count.");
  const safe: [string, string | number | boolean][] = [];
  for (const [name, value] of entries) {
    if (
      !name ||
      name.length > 128 ||
      name === "__proto__" ||
      !(
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value)) ||
        (typeof value === "string" && value.length <= 4096)
      )
    )
      throw RangeError("Invalid vehicle setting.");
    safe.push([name, value]);
  }
  return Object.fromEntries(safe);
}

/** @param data - Handoff from a UI or the destination tab's sessionStorage.
 * @returns A defensive projection; accidentally passing a FrameData cannot
 * serialize the workers’ geometry, cached survey or texture buffers. */
function admit(data: unknown): DriveSelection {
  if (
    !object(data) ||
    Object.keys(data).some(
      (key) => !["world", "model", "values", "geometryQuality", "passengers"].includes(key),
    )
  )
    throw RangeError("Invalid game selection.");
  const { world, model, values, geometryQuality, passengers } = data;
  if (model !== undefined && !supportsDrive(model)) throw RangeError("Invalid driving vehicle.");
  const maxPassengers = roadModels[model ?? defaultRoadModel].passengers;
  if (
    passengers !== undefined &&
    (typeof passengers !== "number" ||
      !Number.isInteger(passengers) ||
      passengers < 0 ||
      passengers > maxPassengers)
  )
    throw RangeError("Invalid passenger count.");
  if (
    !(
      geometryQuality === undefined ||
      geometryQuality === "eco" ||
      geometryQuality === "standard" ||
      geometryQuality === "high" ||
      geometryQuality === "ultra"
    )
  )
    throw RangeError("Invalid vehicle geometry.");
  return {
    ...(world === undefined ? {} : { world: windowRequest(world) }),
    ...(model === undefined ? {} : { model }),
    ...(values === undefined ? {} : { values: vehicleValues(values) }),
    ...(passengers === undefined ? {} : { passengers }),
    ...(geometryQuality === undefined ? {} : { geometryQuality }),
  };
}

/**
 * @param selection - Snapshot supplied synchronously by a click, before a
 * popup permission can expire. Errors leave the source editor untouched.
 * A fresh same-origin tab receives its own one-use packet before navigation.
 * Nothing is written to the opener, URL, localStorage or an existing tab.
 */
export function openDrive(selection: DriveSelection = {}): void {
  const wire = JSON.stringify(admit(selection));
  if (wire.length > charLimit) throw RangeError("Driving selection is too large.");
  const href = new URL(driveGame.href, window.location.origin).href;
  const tab = window.open("", "_blank");
  if (!tab) throw Error("Allow a new tab to start a test drive.");
  try {
    tab.opener = null;
    tab.sessionStorage.setItem(key, wire);
    tab.location.replace(href);
  } catch (cause) {
    tab.close();
    throw Error("Cannot transfer the driving selection to this tab.", { cause });
  }
}

/** @returns The selection once, or undefined for a normal catalogue launch.
 * Call once at application startup, before any React strict-mode mounts.
 * An invalid packet is removed too; a reload always starts clean. */
export function readDrive(): DriveSelection | undefined {
  const wire = window.sessionStorage.getItem(key);
  if (wire === null) return undefined;
  window.sessionStorage.removeItem(key);
  if (wire.length > charLimit) throw RangeError("Driving selection is too large.");
  return admit(JSON.parse(wire));
}
