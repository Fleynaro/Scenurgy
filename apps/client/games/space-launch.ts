import type { GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import { isViewingQuality, type ViewingQuality } from "../gallery/rendering/quality";
import { battleOptions, planetId, roster, type BattleOptions } from "./space/battle-roster";
import type { BattlePlanetId } from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { resolutionModes, type ResolutionMode } from "./drive/graphics";
import { spaceGame } from "./registry";

export interface SpaceSelection {
  readonly model: string;
  readonly preset?: string;
  readonly values?: GalleryValues;
}

export interface SpaceRequest {
  readonly pilot: SpaceSelection;
  readonly contacts: readonly SpaceSelection[];
  readonly quality: GalleryGeometryQuality;
  readonly materials: ViewingQuality;
  readonly seed: number;
  readonly battle?: BattleOptions;
  /** Practice spawn aligned outside the existing hangar, still flown by the player. */
  readonly hangarApproach?: true;
  readonly planet?: BattlePlanetId;
  readonly resolution?: ResolutionMode;
}

type Handoff = Pick<SpaceRequest, "pilot" | "quality">;
const key = "scenurgy.games.space.v1";
const wireLimit = 64 * 1024;
export const spaceGeometry = ["eco", "standard", "high", "ultra"] as const;
export const spaceMaterials = ["eco", "standard", "hd", "ultra"] as const;

function plain(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function geometry(value: unknown): value is GalleryGeometryQuality {
  return spaceGeometry.some((tier) => tier === value);
}

function scalarRecipe(fields: unknown): GalleryValues {
  if (!plain(fields)) throw RangeError("Missing spacecraft settings.");
  const entries = Object.entries(fields);
  if (!entries.length || entries.length > 1024)
    throw RangeError("Invalid spacecraft setting count.");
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
      throw RangeError("Invalid spacecraft setting.");
    safe.push([name, value]);
  }
  return Object.fromEntries(safe);
}

/** Syntax admission never substitutes for the provider's actual field check. */
export function admitSpaceSelection(data: unknown): SpaceSelection {
  if (
    !plain(data) ||
    Object.keys(data).some((field) => !["model", "preset", "values"].includes(field))
  )
    throw RangeError("Invalid spacecraft selection.");
  const { model, preset, values } = data;
  if (
    typeof model !== "string" ||
    model.length > 96 ||
    !/^star-wars\/[a-z\d]+(?:-[a-z\d]+)*$/u.test(model) ||
    (preset !== undefined && (typeof preset !== "string" || !preset || preset.length > 128))
  )
    throw RangeError("Invalid spacecraft identity or preset.");
  return {
    model,
    ...(preset === undefined ? {} : { preset }),
    ...(values === undefined ? {} : { values: scalarRecipe(values) }),
  };
}

export function admitSpaceRequest(data: unknown): SpaceRequest {
  if (
    !plain(data) ||
    Object.keys(data).some(
      (field) =>
        ![
          "pilot",
          "contacts",
          "quality",
          "materials",
          "seed",
          "battle",
          "hangarApproach",
          "planet",
          "resolution",
        ].includes(field),
    )
  )
    throw RangeError("Invalid space flight request.");
  const { pilot, contacts, quality, materials, seed } = data;
  if (
    !Array.isArray(contacts) ||
    contacts.length > 2 ||
    !geometry(quality) ||
    !isViewingQuality(materials) ||
    typeof seed !== "number" ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffff_ffff
  )
    throw RangeError("Invalid space scenario settings.");
  const resolution = resolutionModes.find((r) => r === data.resolution);
  if (data.resolution !== undefined && !resolution) throw RangeError("Unknown rendering scale.");
  const battle = data.battle === undefined ? undefined : battleOptions(data.battle);
  if (battle && contacts.length) throw RangeError("Fleet encounters own the entire roster.");
  if (battle?.observe && pilot !== undefined) throw RangeError("An observer cannot supply a pilot.");
  const player = battle?.observe ? undefined : admitSpaceSelection(pilot);
  const cast = battle ? roster(battle, seed, player) : undefined;
  const practiceContacts = battle ? [] : contacts.map(admitSpaceSelection);
  const hangarApproach = data.hangarApproach;
  if (hangarApproach !== undefined && (hangarApproach !== true || battle ||
    player?.model !== "star-wars/x-wing" || practiceContacts.length !== 1 ||
    practiceContacts[0]?.model !== "star-wars/invisible-hand"))
    throw RangeError("Hangar approach requires the X-wing and Invisible Hand in Free flight.");
  // Wire compatibility only: carry the first NPC drawing here, not an extra ship.
  const first = player ?? (cast?.[0] && { model: "star-wars/" + cast[0].id });
  if (!first) throw RangeError("Empty fleet.");
  return {
    pilot: first,
    ...(resolution && { resolution }),
    ...(battle && { battle }),
    ...(hangarApproach === true && { hangarApproach }),
    ...(data.planet !== undefined && { planet: planetId(data.planet) }),
    contacts: cast
      ? cast.slice(1).map((p) => ({ model: "star-wars/" + p.id }))
      : practiceContacts,
    quality,
    materials,
    seed,
  };
}

function admitHandoff(value: unknown): Handoff {
  if (
    !plain(value) ||
    Object.keys(value).some((field) => field !== "pilot" && field !== "quality") ||
    !geometry(value.quality)
  )
    throw RangeError("Invalid hangar handoff.");
  return { pilot: admitSpaceSelection(value.pilot), quality: value.quality };
}

/** Transfer only a scalar look into a new same-origin tab on the click.
 * No live meshes, opener reference or persistent storage leave Models. */
export function openSpace(value: Handoff): void {
  const wire = JSON.stringify(admitHandoff(value));
  if (wire.length > wireLimit) throw RangeError("Spacecraft selection is too large.");
  const href = new URL(spaceGame.href, window.location.origin).href;
  const tab = window.open("", "_blank");
  if (!tab) throw Error("Allow a new tab to open the hangar.");
  try {
    tab.opener = null;
    tab.sessionStorage.setItem(key, wire);
    tab.location.replace(href);
  } catch (cause) {
    tab.close();
    throw Error("Cannot transfer the spacecraft to this tab.", { cause });
  }
}

export function readSpace(): Handoff | undefined {
  const wire = window.sessionStorage.getItem(key);
  if (wire === null) return undefined;
  window.sessionStorage.removeItem(key);
  if (wire.length > wireLimit) throw RangeError("Spacecraft selection is too large.");
  return admitHandoff(JSON.parse(wire));
}
