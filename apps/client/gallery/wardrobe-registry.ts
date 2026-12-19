import type {
  GalleryBuilder,
  GalleryTextureQuality,
  GalleryGeometryQuality,
  GalleryModel,
  OutfitPreset,
  WearableProvider,
} from "@scenurgy/asset-sdk";
import { wearableLayers } from "@scenurgy/asset-sdk";
import type { RetainedWardrobe } from "./retained-wardrobe";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { archiveAliases, checkedValues, lifecycle } from "./catalog";
import type { Card, Catalog, discover } from "./catalog";
import { canWear, fittingBody, initialLook, isGarment, occupied } from "./wardrobe";
import type { Garment, Look } from "./wardrobe";

/** Only trusted worker modules can supply implementations. Presets refer to provider IDs. */
export interface WardrobeModule {
  readonly default: readonly WearableProvider[];
  readonly outfits?: readonly OutfitPreset[];
}

/** @param base - Existing gallery discovery, run in parallel with equipment imports.
 * @param packs - Trusted build-time glob. @returns Callable worker state plus data-only metadata.
 * No garment-specific mannequin or importer can be supplied by a query string or a save. */
export async function discoverWardrobe(
  base: ReturnType<typeof discover>,
  packs: Readonly<Record<string, () => Promise<WardrobeModule>>>,
) {
  const paths = Object.keys(packs).sort();
  const [{ builders, catalog }, modules] = await Promise.all([
    base,
    Promise.allSettled(paths.map(async (path) => packs[path]?.())),
  ]);
  const providers = new Map<string, WearableProvider>();
  const cards = new Map<string, Garment>();
  const items: Card[] = [...catalog.items],
    warnings = [...catalog.warnings];
  const reserved = new Set(items.flatMap((card) => [card.key, ...(card.previousKeys ?? [])]));
  const body = items.find((card) => card.acceptsEquipment);
  const outfits: OutfitPreset[] = [];
  const pending: OutfitPreset[] = [];
  modules.forEach((result, i) => {
    const pack = paths[i]?.split("/").at(-2) ?? "";
    if (
      result.status !== "fulfilled" ||
      !result.value ||
      !Array.isArray(result.value.default) ||
      !body
    ) {
      warnings.push(
        "Could not load wearables from " + pack + (body ? "" : ": no character builder installed"),
      );
      return;
    }
    const module: WardrobeModule = result.value;
    const state = lifecycle(pack);
    for (const provider of module.default) {
      try {
        const { id, slots, layer, fields, defaults, name } = provider;
        // Preserve the full exact ID for fitting and files. Only the gallery URL is slugged.
        const slug = "wear-" + id.toLowerCase().replace(/[^a-z0-9-]+/gu, "-");
        const key = pack + "/" + slug;
        if (
          !name ||
          !id ||
          !provider.providerVersion ||
          !provider.parameterSchema ||
          providers.has(id) ||
          reserved.has(key) ||
          !slots.length ||
          !slots.every((slot) => typeof slot === "string" && !!slot) ||
          !wearableLayers.includes(layer) ||
          typeof provider.build !== "function" ||
          fields.some((field) => !field.key || field.key === "__proto__") ||
          new Set(fields.map((field) => field.key)).size !== fields.length
        )
          throw Error("Incomplete or duplicate wearable");
        const description = provider.description ?? layer + " · " + slots.join(", ");
        const initial = checkedValues(provider, defaults);
        const presets = (provider.presets ?? []).map((p) => ({
          ...p,
          values: checkedValues(provider, p.values),
        }));
        // Keep a pack's name for its default look without a duplicate generic option.
        const first = presets.findIndex((p) =>
          fields.every((field) => p.values[field.key] === initial[field.key]),
        );
        if (first < 0) presets.unshift({ name: "Default", description, values: initial });
        else if (first > 0) presets.unshift(...presets.splice(first, 1));
        const card: Garment = {
          key,
          pack,
          id: slug,
          ...state,
          category: "Wearables",
          name,
          description,
          fields,
          presets,
          tags: [...provider.tags, ...slots, layer, id, provider.category],
          wearable: {
            id,
            slots,
            layer,
            providerVersion: provider.providerVersion,
            parameterSchema: provider.parameterSchema,
            exclusiveGroups: provider.exclusiveGroups,
            ...(provider.exclusiveSlots ? { exclusiveSlots: provider.exclusiveSlots } : {}),
          },
          heavy: false,
        };
        reserved.add(key);
        const withCost = { ...card, heavy: !!fittingBody(catalog, card)?.heavy };
        cards.set(id, withCost);
        providers.set(id, provider);
        items.push(withCost);
      } catch (error) {
        warnings.push(pack + " · " + (error instanceof Error ? error.message : "Invalid wearable"));
      }
    }
    if (module.outfits) pending.push(...module.outfits);
  });
  // Resolve shortcuts last so a complete set can combine several independently installed packs.
  for (const preset of pending) {
    const seen: Garment[] = [];
    if (
      preset.name &&
      Array.isArray(preset.providers) &&
      preset.providers.length &&
      preset.providers.every((id: string) => {
        const card = cards.get(id);
        if (!card || seen.some((c) => occupied(c.wearable, card.wearable))) return false;
        seen.push(card);
        return true;
      })
    )
      outfits.push({ name: preset.name, providers: preset.providers });
    else warnings.push("Incomplete or conflicting outfit: " + preset.name);
  }
  // An incomplete installation must not silently fall back to an unclothed preview.
  // Keep the original standalone builder usable if its starter set cannot be loaded.
  const verified = items.map((item) => {
    const seen: Garment[] = [];
    if (
      item.equipmentDefaults?.some((id) => {
        const card = cards.get(id);
        if (!card || !canWear(item, card) || seen.some((c) => occupied(c.wearable, card.wearable)))
          return true;
        seen.push(card);
        return false;
      })
    ) {
      warnings.push("Missing or conflicting starter outfit for " + item.name);
      const standalone = { ...item };
      delete standalone.acceptsEquipment;
      delete standalone.equipDefaultsOnOpen;
      return standalone;
    }
    return item;
  });
  const usable = verified.filter(
    (c) => !isGarment(c) || !!fittingBody({ items: verified, warnings }, c),
  );
  return {
    builders,
    providers,
    catalog: { items: archiveAliases(usable), warnings, outfits } satisfies Catalog,
  };
}

/** @param registry - Worker-local installation. @param key - Gallery key or requested body.
 * @param request - Full recipe; omit only for the cover or azimuth strip.
 * @param wardrobe - Optional single neutral body for live editor requests only.
 * @returns A single real rig and bound meshes for rendering, pose inspection and picking.
 * Resolve and validate every key/value before paying for body construction. */
export async function buildPreview(
  registry: {
    readonly builders: ReadonlyMap<string, GalleryBuilder>;
    readonly providers: ReadonlyMap<string, WearableProvider>;
    readonly catalog: Catalog;
  },
  key: string,
  request?: Look,
  wardrobe?: RetainedWardrobe,
  textureQuality?: GalleryTextureQuality,
  geometryQuality?: GalleryGeometryQuality,
): Promise<GalleryModel> {
  const card = registry.catalog.items.find((c) => c.key === key);
  if (!card) throw Error("Builder not installed.");
  const look = request ?? initialLook(registry.catalog, card);
  const builder = registry.builders.get(look.key);
  if (!builder || (request && request.key !== key)) throw Error("Invalid body selection.");
  const values = checkedValues(builder, look.values);
  if (!look.outfit.length) {
    if (request) wardrobe?.clear();
    const context = geometryQuality && builder.buildGeometry ? { geometryQuality } : undefined;
    if (textureQuality !== undefined && builder.buildInspection)
      return builder.buildInspection(values, textureQuality, context);
    if (context && builder.buildGeometry) return builder.buildGeometry(values, context);
    return builder.build(values);
  }
  if (
    !builder.equipmentBody ||
    look.outfit.length > registry.providers.size ||
    (request && !card.acceptsEquipment)
  )
    throw Error("Unsupported outfit selection.");
  const bodyCard = registry.catalog.items.find((c) => c.key === look.key);
  const providers = look.outfit.map((p) => {
    const provider = registry.providers.get(p.provider);
    const garment = registry.catalog.items.find((c) => c.wearable?.id === p.provider);
    if (!provider || !garment || !isGarment(garment))
      throw Error("Wearable not installed: " + p.provider);
    if (!bodyCard || !canWear(bodyCard, garment))
      throw Error("Wearable source is not available for this character: " + p.provider);
    if (
      provider.providerVersion !== p.providerVersion ||
      provider.parameterSchema !== p.parameterSchema
    )
      throw Error("Wearable version mismatch: " + p.provider);
    checkedValues(provider, p.values);
    return provider;
  });
  if (request && wardrobe)
    return wardrobe.fit(key, builder, values, (body) =>
      composeOutfit(body, providers, look.outfit),
    );
  return composeOutfit(await builder.equipmentBody(values), providers, look.outfit);
}
