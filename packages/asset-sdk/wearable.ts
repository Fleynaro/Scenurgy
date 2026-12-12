import type { LocalPose } from "./construction";

/**
 * Extensible semantic address for a wearable attachment point.
 *
 * IDs are strings rather than a closed enum so third-party packs can introduce
 * species-specific sockets without changing the shared SDK. Canonical IDs
 * should be namespaced (for example "body:head", "body:backpack").
 */
export type WearableSlotId = string;

/** Anatomical region used for coverage and body visibility, not a render mesh name. */
export type BodyRegionId = string;

/** Independent garment depth. Slot occupancy and layer ordering are separate concepts. */
export const wearableLayers = [
  "skin",
  "underlayer",
  "base",
  "mid",
  "outer",
  "protective",
  "armor",
  "accessory",
  "attachment",
] as const;
export type WearableLayer = (typeof wearableLayers)[number];

/** Stable rig family identity; adapters translate a rig into a compatible family. */
export interface WearableRigProfile {
  readonly family: string;
  readonly version: number;
  readonly capabilities: readonly string[];
  readonly bones: Readonly<Record<string, string>>;
  readonly sockets: Readonly<Record<string, LocalPose>>;
}

/** Body channels are normalized unless a unit is explicitly supplied. */
export interface BodyMorphChannel {
  readonly id: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly unit?: "normalized" | "metres" | "radians";
}

/** A species can expose non-human anatomy without teaching the wearable SDK about that species. */
export interface CharacterMorphologyProfile {
  readonly species: string;
  readonly tags: readonly string[];
  readonly appendages: readonly {
    readonly id: string;
    readonly kind: string;
    readonly clearance: number;
    readonly socket?: string;
  }[];
  readonly excludedRegions: readonly BodyRegionId[];
}

/** Immutable fitting target exported by a character provider. */
export interface CharacterAppearanceTarget {
  readonly instanceId: string;
  readonly rig: WearableRigProfile;
  readonly stature: number;
  readonly morphs: readonly BodyMorphChannel[];
  readonly morphology: CharacterMorphologyProfile;
  readonly bodyRegions: readonly {
    readonly id: BodyRegionId;
    readonly visible: boolean;
    readonly bounds?: readonly [number, number, number, number, number, number];
  }[];
}

/** Rules for a slot are data and may be extended by installed packs. */
export interface WearableSlotDefinition {
  readonly id: WearableSlotId;
  readonly label: string;
  readonly parent?: WearableSlotId;
  readonly aliases?: readonly WearableSlotId[];
  readonly region?: BodyRegionId;
  readonly side?: "left" | "right" | "center" | "bilateral";
  readonly capacity: number;
  readonly allowedLayers: readonly WearableLayer[];
  readonly stacking: "exclusive" | "ordered" | "unbounded";
  readonly tags: readonly string[];
}

/** Body-fitting controls consumed by a provider's geometry recipe. */
export interface WearableFitProfile {
  readonly strategy: "skinned" | "landmark" | "morph-corrective" | "rigid-socket" | "hybrid";
  readonly supportedRigFamilies: readonly string[];
  readonly supportedSpecies: readonly string[];
  readonly requiredCapabilities: readonly string[];
  readonly excludedMorphologies: readonly string[];
  readonly ease: number;
  readonly compression: number;
  readonly oversize: number;
  readonly morphResponses: Readonly<Record<string, number>>;
  readonly clearance: Readonly<Record<string, number>>;
}

/** A provider-independent wearable item declaration. */
export interface WearableDefinition {
  readonly id: string;
  readonly provider: string;
  readonly providerVersion: string;
  readonly category:
    | "clothing"
    | "armor"
    | "accessory"
    | "backpack"
    | "tool"
    | "prosthetic"
    | "cosmetic";
  readonly slots: readonly WearableSlotId[];
  readonly layer: WearableLayer;
  readonly priority: number;
  readonly exclusiveGroups: readonly string[];
  /** A sealed channel blocks other layers too, independently of priority. */
  readonly exclusiveSlots?: readonly WearableSlotId[];
  /** Optional opaque mask. Omitted retains the original coverage-as-mask
   * for existing definitions. Explicit [] keeps all underlying regions. */
  readonly hiddenRegions?: readonly BodyRegionId[];
  /** Anatomy which this particular cut cannot accommodate. */
  readonly incompatibleRegions?: readonly BodyRegionId[];
  readonly tags: readonly string[];
  readonly coverage: readonly BodyRegionId[];
  readonly replacesRegions: readonly BodyRegionId[];
  readonly fit: WearableFitProfile;
  readonly parameterSchema: string;
}

/** One concrete wearable instance in an outfit. */
export interface EquippedWearable {
  readonly instanceId: string;
  readonly item: string;
  readonly provider: string;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly slotOverrides?: readonly WearableSlotId[];
  readonly materialOverrides?: Readonly<Record<string, string | number>>;
  readonly enabled: boolean;
}

/** Saved, deterministic character appearance composition. */
export interface OutfitRecipe {
  readonly schemaVersion: 1;
  readonly character: CharacterAppearanceTarget;
  readonly items: readonly EquippedWearable[];
  readonly seed: number;
}

/** Machine-readable diagnostics are suitable for both UI and tests. */
export interface WearableDiagnostic {
  readonly severity: "info" | "warning" | "error";
  readonly code:
    | "unknown-slot"
    | "slot-capacity"
    | "slot-conflict"
    | "unsupported-rig"
    | "unsupported-species"
    | "missing-capability"
    | "excluded-morphology"
    | "invalid-parameter"
    | "coverage-conflict";
  readonly itemInstanceId: string;
  readonly message: string;
  readonly relatedItems?: readonly string[];
}

/** Resolved composition plan; geometry providers build only the requested LOD. */
export interface WearableCompositionPlan {
  readonly accepted: readonly EquippedWearable[];
  readonly rejected: readonly EquippedWearable[];
  readonly hiddenBodyRegions: readonly BodyRegionId[];
  readonly diagnostics: readonly WearableDiagnostic[];
}

/** Stable canonical slots supplied by the SDK; packs may register additional slots. */
export const canonicalWearableSlots: readonly WearableSlotDefinition[] = [
  {
    id: "body:ears",
    label: "Ears",
    region: "ears",
    capacity: 2,
    allowedLayers: ["accessory", "armor"],
    stacking: "ordered",
    tags: ["head"],
  },
  {
    id: "body:wrists",
    label: "Wrists",
    capacity: 3,
    allowedLayers: ["base", "protective", "armor", "accessory"],
    stacking: "ordered",
    tags: ["hands"],
  },
  {
    id: "body:tail",
    label: "Tail",
    region: "tail",
    capacity: 3,
    allowedLayers: ["base", "outer", "armor", "accessory", "attachment"],
    stacking: "ordered",
    tags: ["tail"],
  },
  {
    id: "body:scalp",
    label: "Scalp",
    region: "head",
    capacity: 1,
    allowedLayers: ["base", "accessory"],
    stacking: "ordered",
    tags: ["head"],
  },
  {
    id: "body:headwear",
    label: "Headwear",
    region: "head",
    capacity: 2,
    allowedLayers: ["outer", "armor", "accessory"],
    stacking: "ordered",
    tags: ["head", "helmet"],
  },
  {
    id: "body:face",
    label: "Face",
    region: "face",
    capacity: 4,
    allowedLayers: ["accessory", "attachment", "armor"],
    stacking: "ordered",
    tags: ["head", "face"],
  },
  {
    id: "body:eyewear",
    label: "Eyewear",
    region: "eyes",
    capacity: 2,
    allowedLayers: ["accessory", "armor"],
    stacking: "ordered",
    tags: ["head", "face"],
  },
  {
    id: "body:neck",
    label: "Neck",
    region: "neck",
    capacity: 3,
    allowedLayers: ["base", "mid", "outer", "accessory"],
    stacking: "ordered",
    tags: ["torso"],
  },
  {
    id: "body:torso",
    label: "Torso",
    region: "torso",
    capacity: 4,
    allowedLayers: ["underlayer", "base", "mid", "outer", "protective", "armor"],
    stacking: "ordered",
    tags: ["torso", "clothing", "armor"],
  },
  {
    id: "body:shoulder-left",
    label: "Left shoulder",
    region: "left-arm",
    side: "left",
    capacity: 2,
    allowedLayers: ["outer", "armor", "accessory"],
    stacking: "ordered",
    tags: ["arm", "armor"],
  },
  {
    id: "body:shoulder-right",
    label: "Right shoulder",
    region: "right-arm",
    side: "right",
    capacity: 2,
    allowedLayers: ["outer", "armor", "accessory"],
    stacking: "ordered",
    tags: ["arm", "armor"],
  },
  {
    id: "body:arms",
    label: "Arms",
    capacity: 3,
    allowedLayers: ["underlayer", "base", "mid", "outer", "protective", "armor"],
    stacking: "ordered",
    tags: ["arm", "clothing", "armor"],
  },
  {
    id: "body:hands",
    label: "Hands",
    region: "hands",
    capacity: 3,
    allowedLayers: ["base", "protective", "armor", "accessory"],
    stacking: "ordered",
    tags: ["hands", "gloves"],
  },
  {
    id: "body:waist",
    label: "Waist",
    region: "waist",
    capacity: 4,
    allowedLayers: ["base", "mid", "outer", "armor", "accessory"],
    stacking: "ordered",
    tags: ["waist", "belt"],
  },
  {
    id: "body:legs",
    label: "Legs",
    region: "legs",
    capacity: 4,
    allowedLayers: ["underlayer", "base", "mid", "outer", "protective", "armor"],
    stacking: "ordered",
    tags: ["legs", "clothing", "armor"],
  },
  {
    id: "body:feet",
    label: "Feet",
    region: "feet",
    capacity: 3,
    allowedLayers: ["base", "outer", "protective", "armor", "accessory"],
    stacking: "ordered",
    tags: ["feet", "footwear"],
  },
  {
    id: "body:back",
    label: "Back",
    region: "back",
    capacity: 4,
    allowedLayers: ["base", "outer", "armor", "accessory", "attachment"],
    stacking: "ordered",
    tags: ["back", "pack", "cape"],
  },
  {
    id: "body:hip-left",
    label: "Left hip",
    region: "waist",
    side: "left",
    capacity: 3,
    allowedLayers: ["outer", "armor", "accessory", "attachment"],
    stacking: "ordered",
    tags: ["waist", "holster"],
  },
  {
    id: "body:hip-right",
    label: "Right hip",
    region: "waist",
    side: "right",
    capacity: 3,
    allowedLayers: ["outer", "armor", "accessory", "attachment"],
    stacking: "ordered",
    tags: ["waist", "holster"],
  },
  {
    id: "body:hand-left",
    label: "Left hand attachment",
    side: "left",
    capacity: 2,
    allowedLayers: ["accessory", "attachment"],
    stacking: "ordered",
    tags: ["held", "tool"],
  },
  {
    id: "body:hand-right",
    label: "Right hand attachment",
    side: "right",
    capacity: 2,
    allowedLayers: ["accessory", "attachment"],
    stacking: "ordered",
    tags: ["held", "tool"],
  },
];

/**
 * Resolve item compatibility and deterministic slot conflicts before geometry
 * generation. This admission pass intentionally does not guess geometric fit:
 * actual clipping and penetration are reported by the provider's fit validator.
 */
export function planWearableComposition(
  target: CharacterAppearanceTarget,
  definitions: ReadonlyMap<string, WearableDefinition>,
  items: readonly EquippedWearable[],
  slots: readonly WearableSlotDefinition[] = canonicalWearableSlots,
): WearableCompositionPlan {
  const slotById = new Map<string, WearableSlotDefinition>();
  const aliases = new Map<string, string>();
  for (const slot of slots) {
    if (slotById.has(slot.id) || aliases.has(slot.id))
      throw new Error(`Duplicate wearable slot "${slot.id}"`);
    if (!Number.isSafeInteger(slot.capacity) || slot.capacity < 1)
      throw Error("Invalid wearable slot capacity");
    slotById.set(slot.id, slot);
    for (const alias of slot.aliases ?? []) {
      if (aliases.has(alias) || slotById.has(alias))
        throw new Error(`Ambiguous wearable slot alias "${alias}"`);
      aliases.set(alias, slot.id);
    }
  }

  const accepted: EquippedWearable[] = [];
  const rejected: EquippedWearable[] = [];
  const diagnostics: WearableDiagnostic[] = [];
  const occupied = new Map<string, { item: EquippedWearable; claim: Occupancy }[]>();
  const ids = new Set<string>();
  const groups = new Map<string, EquippedWearable>();

  // Stable priority order makes saved outfits replay identically regardless of input enumeration.
  const ordered = [...items]
    .filter((item) => item.enabled)
    .sort((a, b) => {
      const ap = definitions.get(a.item)?.priority ?? 0;
      const bp = definitions.get(b.item)?.priority ?? 0;
      // Locale-sensitive collation can choose a different winner after a save moves devices.
      return bp - ap || (a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0);
    });

  for (const item of ordered) {
    const definition = definitions.get(item.item);
    if (ids.has(item.instanceId)) throw Error("Duplicate wearable instance " + item.instanceId);
    ids.add(item.instanceId);
    if (!definition || definition.provider !== item.provider || definition.id !== item.item) {
      rejected.push(item);
      diagnostics.push({
        severity: "error",
        code: "invalid-parameter",
        itemInstanceId: item.instanceId,
        message: `Unknown wearable item "${item.item}"`,
      });
      continue;
    }
    const reason = compatibilityFailure(target, item, definition);
    if (reason) {
      rejected.push(item);
      diagnostics.push(reason);
      continue;
    }

    const resolvedSlots = (item.slotOverrides?.length ? item.slotOverrides : definition.slots).map(
      (id) => aliases.get(id) ?? id,
    );
    const sealed = (definition.exclusiveSlots ?? []).map((id) => aliases.get(id) ?? id);
    if (
      !resolvedSlots.length ||
      new Set(resolvedSlots).size !== resolvedSlots.length ||
      sealed.some((id) => !resolvedSlots.includes(id))
    ) {
      rejected.push(item);
      diagnostics.push({
        severity: "error",
        code: "invalid-parameter",
        itemInstanceId: item.instanceId,
        message: "Missing, repeated or displaced exclusive wearable slot",
      });
      continue;
    }
    const claim = { slots: resolvedSlots, layer: definition.layer, exclusiveSlots: sealed };
    let conflict: WearableDiagnostic | undefined;
    for (const id of resolvedSlots) {
      const slot = slotById.get(id);
      if (!slot) {
        conflict = {
          severity: "error",
          code: "unknown-slot",
          itemInstanceId: item.instanceId,
          message: `Slot "${id}" is not registered`,
        };
        break;
      }
      if (!slot.allowedLayers.includes(definition.layer)) {
        conflict = {
          severity: "error",
          code: "slot-conflict",
          itemInstanceId: item.instanceId,
          message: `Layer "${definition.layer}" is not allowed in slot "${id}"`,
        };
        break;
      }
      const current = occupied.get(id) ?? [];
      if (
        (slot.stacking === "exclusive" && current.length > 0) ||
        current.length >= slot.capacity
      ) {
        conflict = {
          severity: "error",
          code: "slot-capacity",
          itemInstanceId: item.instanceId,
          message: `Slot "${id}" has no remaining capacity`,
          relatedItems: current.map((value) => value.item.instanceId),
        };
        break;
      }
      const blocker = current.find((entry) =>
        conflictsAt(id, claim, entry.claim, slot.stacking === "ordered"),
      );
      if (blocker) {
        conflict = {
          severity: "error",
          code: "slot-conflict",
          itemInstanceId: item.instanceId,
          message: "Conflicting wearable layer in " + id,
          relatedItems: [blocker.item.instanceId],
        };
        break;
      }
    }
    if (!conflict) {
      for (const group of definition.exclusiveGroups) {
        const existing = groups.get(group);
        if (existing) {
          conflict = {
            severity: "error",
            code: "slot-conflict",
            itemInstanceId: item.instanceId,
            message: `Exclusive group "${group}" is already occupied`,
            relatedItems: [existing.instanceId],
          };
          break;
        }
      }
    }
    if (conflict) {
      rejected.push(item);
      diagnostics.push(conflict);
      continue;
    }
    accepted.push(item);
    for (const id of resolvedSlots) {
      const entries = occupied.get(id) ?? [];
      entries.push({ item, claim });
      occupied.set(id, entries);
    }
    for (const group of definition.exclusiveGroups) groups.set(group, item);
  }

  const hiddenBodyRegions = [
    ...new Set(
      accepted.flatMap((item) => {
        const definition = definitions.get(item.item);
        return definition
          ? [...(definition.hiddenRegions ?? definition.coverage), ...definition.replacesRegions]
          : [];
      }),
    ),
  ].sort();
  return { accepted, rejected, hiddenBodyRegions, diagnostics };
}

/** @returns A structured compatibility failure, or undefined for a supported target. */
function compatibilityFailure(
  target: CharacterAppearanceTarget,
  item: EquippedWearable,
  definition: WearableDefinition,
): WearableDiagnostic | undefined {
  const fit = definition.fit;
  const failure = (code: WearableDiagnostic["code"], message: string): WearableDiagnostic => ({
    severity: "error",
    code,
    itemInstanceId: item.instanceId,
    message,
  });
  if (!fit.supportedRigFamilies.includes(target.rig.family))
    return failure(
      "unsupported-rig",
      `Rig "${target.rig.family}" is not supported by "${definition.id}"`,
    );
  if (
    fit.supportedSpecies.length &&
    !fit.supportedSpecies.includes(target.morphology.species) &&
    !target.morphology.tags.some((tag) => fit.supportedSpecies.includes(tag))
  )
    return failure(
      "unsupported-species",
      `Species profile "${target.morphology.species}" is not supported by "${definition.id}"`,
    );
  const missing = fit.requiredCapabilities.filter(
    (capability) => !target.rig.capabilities.includes(capability),
  );
  if (missing.length)
    return failure("missing-capability", `Missing rig capabilities: ${missing.join(", ")}`);
  const blocked = definition.incompatibleRegions?.find(
    (region) =>
      target.bodyRegions.some((entry) => entry.id === region) ||
      target.morphology.appendages.some((entry) => entry.id === region),
  );
  if (blocked) return failure("excluded-morphology", "Incompatible body region " + blocked);
  const excluded = fit.excludedMorphologies.find((tag) => target.morphology.tags.includes(tag));
  if (excluded)
    return failure(
      "excluded-morphology",
      `Morphology "${excluded}" is excluded by "${definition.id}"`,
    );
  return undefined;
}

/** Minimum data needed by an editor before loading geometry. */
type Occupancy = Pick<WearableDefinition, "slots" | "layer" | "exclusiveSlots">;

/** @param id - One canonical common channel. @param a - First claim.
 * @param b - Second claim. @param ordered - Whether a depth may be claimed only once.
 * @returns True when a closed fit or repeated depth prevents simultaneous occupancy. */
function conflictsAt(id: string, a: Occupancy, b: Occupancy, ordered: boolean): boolean {
  return (
    (ordered && a.layer === b.layer) ||
    !!a.exclusiveSlots?.includes(id) ||
    !!b.exclusiveSlots?.includes(id)
  );
}

/** @param first - Installed declaration with canonical slot IDs.
 * @param second - Proposed alternative. @returns First direct conflict
 * in ordered channels. Discovery, aliases and capacity require the full plan. */
export function wearableConflict(first: Occupancy, second: Occupancy): string | undefined {
  return first.slots.find(
    (slot) => second.slots.includes(slot) && conflictsAt(slot, first, second, true),
  );
}
