import { wearableConflict } from "@scenurgy/asset-sdk";
import type { GalleryValues, WearableProvider } from "@scenurgy/asset-sdk";
import { acceptsKey, checkedValues, priorPackKey, readSettings } from "./catalog";
import type { Card, Catalog } from "./catalog";

/** Catalog names and field schemas can cross threads. Never transfer a provider's code. */
export type Wearable = Pick<
  WearableProvider,
  | "id"
  | "slots"
  | "layer"
  | "exclusiveSlots"
  | "exclusiveGroups"
  | "providerVersion"
  | "parameterSchema"
>;
export type Garment = Card & { readonly wearable: Wearable };
export interface Piece {
  /** Pin the exact provider, not a display name or a filtered row index. */
  readonly provider: string;
  readonly providerVersion: string;
  readonly parameterSchema: string;
  /** The editor always uses all parameters, even when a control is currently hidden. */
  readonly values: GalleryValues;
}
export interface Look {
  /** Real builder key. A wearable deep link resolves to a body and one initial piece. */
  readonly key: string;
  readonly values: GalleryValues;
  readonly outfit: readonly Piece[];
}

/** @param item - One installed preview. @returns Whether it is an editable wearable. */
export function isGarment(item: Card): item is Garment {
  return !!item.wearable;
}

/** @param card - Installed item. @returns A fresh occurrence using its first complete preset. */
export function piece(card: Garment): Piece {
  return {
    provider: card.wearable.id,
    providerVersion: card.wearable.providerVersion,
    parameterSchema: card.wearable.parameterSchema,
    values: card.presets[0]?.values ?? {},
  };
}

export const originalAraWearableTag = "ara-original";

/** @param body - A real body card. @param garment - A registered wearable card.
 * @returns Source eligibility only; composeOutfit still performs the physical fit checks.
 * Original Ara mesh bindings and legacy wardrobe are intentionally distinct. */
export function canWear(body: Card, garment: Garment): boolean {
  if (!body.acceptsEquipment) return false;
  if (body.equipmentWearableTag)
    return !garment.deprecated && garment.tags.includes(body.equipmentWearableTag);
  return !garment.tags.includes(originalAraWearableTag);
}

/** This installed semantic tag affects a fresh wearable preview only.
 * It never rewrites the hairstyle of an existing, saved or explicit body. */
export const araShortHairPreviewTag = "ara-preview-short-hair";

function compatiblePreviewPreset(body: Card, garment: Garment) {
  return garment.tags.includes(araShortHairPreviewTag)
    ? body.presets.find((p) => p.values.hair === "buzz" || p.values.hair === "bald")
    : body.presets[0];
}

/** @param catalog - Installed cards. @param garment - The wearable being previewed.
 * @returns A real source-compatible mannequin with any required installed preview preset. */
export function fittingBody(catalog: Catalog, garment: Garment): Card | undefined {
  const shortHair = garment.tags.includes(araShortHairPreviewTag);
  const candidates = catalog.items.filter(
    (card) => canWear(card, garment) && (!shortHair || compatiblePreviewPreset(card, garment)),
  );
  return candidates.find((c) => !!c.deprecated === !!garment.deprecated) ?? candidates[0];
}

/** @param catalog - Installed garments. @param body - Active real body.
 * @returns Pinned editable pieces from its declared starter recipe, not substitute models. */
export function starterOutfit(catalog: Catalog, body: Card): Piece[] {
  if (!body.acceptsEquipment) return [];
  return (body.equipmentDefaults ?? []).map((id) => {
    const card = catalog.items.find((c) => isGarment(c) && c.wearable.id === id);
    if (!card || !isGarment(card) || !canWear(body, card))
      throw Error("Starter item unavailable for " + body.name + ": " + id);
    return piece(card);
  });
}

/** @param catalog - Complete cloneable metadata.
 * @param entry - Trusted initial card or worker thumbnail target.
 * @param preset - Resolved index on the linked card, not on its fallback body.
 * @returns The same real body and settings for a card's cover, spin and first live view. */
export function initialLook(catalog: Catalog, entry: Card, preset = 0): Look {
  const body = isGarment(entry) ? fittingBody(catalog, entry) : entry;
  if (!body) throw Error("Install a compatible character builder first.");
  const linkedValues = entry.presets[preset]?.values ?? entry.presets[0]?.values;
  return {
    key: body.key,
    values: isGarment(entry) ? (compatiblePreviewPreset(body, entry)?.values ?? {}) : (linkedValues ?? {}),
    outfit: isGarment(entry)
      ? fitting(
          new Map(catalog.items.filter(isGarment).map((c) => [c.wearable.id, c])),
          [],
          [entry],
          body.equipmentDefaults,
        ).outfit.map((p) =>
          p.provider === entry.wearable.id && linkedValues ? { ...p, values: linkedValues } : p,
        )
      : body.equipDefaultsOnOpen
        ? starterOutfit(catalog, body)
        : [],
  };
}

/** @param a - Pinned selection. @param b - Proposed additional item.
 * @returns Whether the explicit equip action must replace an occupied channel.
 * Physical fit is still checked independently by the composer on the worker. */
export function occupied(a: Wearable, b: Wearable): boolean {
  return (
    a.id === b.id ||
    wearableConflict(a, b) !== undefined ||
    a.exclusiveGroups.some((group) => b.exclusiveGroups.includes(group))
  );
}

/** @param cards - Current installation indexed by exact provider key.
 * @param current - Existing draft; never mutated.
 * @param additions - One item or a prechecked set. Keep custom colours of existing members.
 * @param defaults - Optional, visible body-supplied layers only on the first equip.
 * @returns Replacement names for confirmation and an atomic new outfit, preserving other layers. */
export function fitting(
  cards: ReadonlyMap<string, Garment>,
  current: readonly Piece[],
  additions: readonly Garment[],
  defaults: readonly string[] = [],
) {
  const removed: string[] = [];
  // Never resurrect an explicitly removed starter item while editing a populated outfit.
  const starter =
    current.length || !additions.length
      ? []
      : defaults.flatMap((id) => {
          const card = cards.get(id);
          if (!card) throw Error("Starter item unavailable: " + id);
          return additions.some((a) => occupied(a.wearable, card.wearable)) ? [] : [piece(card)];
        });
  const keep = [...starter, ...current].filter(({ provider }) => {
    const before = cards.get(provider);
    if (!before) throw Error("Wearable unavailable: " + provider);
    if (
      additions.some((a) => a.wearable.id !== provider && occupied(a.wearable, before.wearable))
    ) {
      removed.push(before.name);
      return false;
    }
    return true;
  });
  return {
    removed,
    outfit: [
      ...keep,
      ...additions.filter((a) => !keep.some((p) => p.provider === a.wearable.id)).map(piece),
    ],
  };
}

/** @param look - The complete active draft, including body controls.
 * @param provider - Exact row chosen by the user, not its display label.
 * @returns A new look with the selected item removed. The final removal
 * deliberately restores the standalone body preset, just like Clear outfit. */
export function withoutGarment(look: Look, provider: string): Look {
  return { ...look, outfit: look.outfit.filter((piece) => piece.provider !== provider) };
}

/** @param a - Last explicitly submitted or rendered recipe. @param b - Current draft.
 * @returns True even after returning a selector or slider to its original value.
 * No serialization in the render loop; unedited items share references across history. */
export function sameLook(a: Look, b: Look): boolean {
  const same = (x: GalleryValues, y: GalleryValues) =>
    x === y || Object.keys(x).every((key) => x[key] === y[key]);
  return (
    a === b ||
    (a.key === b.key &&
      same(a.values, b.values) &&
      (a.outfit === b.outfit ||
        (a.outfit.length === b.outfit.length &&
          a.outfit.every((p, i) => {
            const other = b.outfit[i];
            return other?.provider === p.provider && same(p.values, other.values);
          }))))
  );
}

/** @param look - Complete local recipe. @returns The original envelope for standalone models,
 * a versioned composition for a dressed body. Never persist mesh buffers or code. */
export function saveLook(look: Look) {
  return {
    builder: look.key,
    values: look.values,
    ...(look.outfit.length ? { version: 2, outfit: look.outfit } : { version: 1 }),
  };
}

/** @param catalog - Local installation only. @param item - Current real body or ordinary model.
 * @param data - Parsed settings. @returns A complete history entry, never a partial import.
 * Accept a different body only within the equipment workbench. Never silently drop missing clothes. */
export function readLook(catalog: Catalog, item: Card, data: unknown): Look {
  // An old file may name the now-replaced canonical builder. Only an explicit import
  // into its archived editor may reclaim that name; URLs and favorites stay canonical.
  const previous = priorPackKey(item);
  if (
    previous &&
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    "builder" in data &&
    data.builder === previous
  )
    data = { ...data, builder: item.key };
  if (!item.acceptsEquipment || !data || typeof data !== "object" || !("builder" in data)) {
    return { key: item.key, values: readSettings(item, data), outfit: [] };
  }
  const requested = data.builder;
  const body = catalog.items.find((c) => c.acceptsEquipment && acceptsKey(c, requested));
  if (!body) throw Error("Character builder is not installed.");
  if (!("version" in data) || data.version !== 2)
    return { key: body.key, values: readSettings(body, data), outfit: [] };
  const pieces = catalog.items.filter(isGarment);
  if (
    !("values" in data) ||
    !("outfit" in data) ||
    Object.keys(data).length !== 4 ||
    !Array.isArray(data.outfit) ||
    !data.outfit.length ||
    data.outfit.length > pieces.length
  )
    throw Error("Invalid outfit settings.");
  const selected: Garment[] = [];
  const outfit = data.outfit.map((p: unknown) => {
    if (
      !p ||
      typeof p !== "object" ||
      !("provider" in p) ||
      !("values" in p) ||
      !("providerVersion" in p) ||
      !("parameterSchema" in p) ||
      Object.keys(p).length !== 4
    )
      throw Error("Invalid wearable settings.");
    const card = pieces.find((c) => c.wearable.id === p.provider);
    if (!card) throw Error("A wearable in this outfit is not installed.");
    if (!canWear(body, card)) throw Error(card.name + " is not available for " + body.name + ".");
    if (
      p.providerVersion !== card.wearable.providerVersion ||
      p.parameterSchema !== card.wearable.parameterSchema
    )
      throw Error("This outfit requires a different edition of " + card.name);
    if (selected.some((c) => occupied(c.wearable, card.wearable)))
      throw Error("Conflicting outfit slots.");
    selected.push(card);
    return {
      provider: card.wearable.id,
      providerVersion: card.wearable.providerVersion,
      parameterSchema: card.wearable.parameterSchema,
      values: checkedValues(card, p.values),
    };
  });
  return {
    key: body.key,
    values: readSettings(body, { version: 1, builder: body.key, values: data.values }),
    outfit,
  };
}
