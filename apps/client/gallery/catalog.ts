import {
  checkedGalleryValues as checkedValues,
  GallerySurfaceMapBudget,
  galleryFlowStride,
  isWindowRoom,
  validGalleryStock,
  validGalleryOpticalBeam,
  galleryPlanarReflection,
  validGalleryAnalyticPaint,
  rigBuffers,
} from "@scenurgy/asset-sdk";
import { measureModel } from "./rendering/bounds";
import type {
  GalleryBuilder,
  GalleryValues,
  GalleryModel,
  OutfitPreset,
} from "@scenurgy/asset-sdk";

import type { Wearable } from "./wardrobe";
export { checkedValues };

/** Metadata only. Provider closures never cross the worker boundary. */
export type Card = Omit<GalleryBuilder, "build" | "equipmentBody" | "buildInspection" | "buildGeometry"> & {
  readonly pack: string;
  readonly key: string;
  readonly wearable?: Wearable;
  readonly acceptsEquipment?: true;
  readonly hasInspectionMaps?: true;
};
export interface Catalog {
  readonly items: readonly Card[];
  readonly outfits?: readonly OutfitPreset[];
  readonly warnings: readonly string[];
}
const galleryKey = /^[a-z0-9-]+\/[a-z0-9-]+$/u;

/** @param item - Card with unambiguous aliases admitted during discovery.
 * @param key - Untrusted bookmark or settings value.
 * @returns Whether the current editor can read this builder identity. */
export function acceptsKey(item: Card, key: unknown): boolean {
  return typeof key === "string" && (key === item.key || !!item.previousKeys?.includes(key));
}

const archivedSuffix = "-deprecated";

/** @param pack - Trusted directory slug. @param marker - Optional opt-in inside an active pack.
 * @returns Only cloneable metadata. Archiving an entire pack covers body and wearable cards alike. */
export function lifecycle(pack: string, marker?: boolean) {
  if (!optionalFlag(marker)) throw Error("Invalid gallery lifecycle flag");
  return marker || pack.endsWith(archivedSuffix) ? { deprecated: true } : {};
}

/** @param item - Card from a renamed directory.
 * @returns The historical key before a whole pack moved, not an override for a live builder. */
export function priorPackKey(item: Pick<Card, "pack" | "id">): string | undefined {
  if (!item.pack.endsWith(archivedSuffix)) return;
  const source = item.pack.slice(0, -archivedSuffix.length);
  return source ? source + "/" + item.id : undefined;
}

/** @param items - All cards, after resolving explicit aliases.
 * @returns Alias old bookmarks only when no current builder or explicit alias claims the key.
 * Never register duplicate providers or redirect a canonical URL to an obsolete model. */
export function archiveAliases(items: readonly Card[]): Card[] {
  const reserved = new Set(items.flatMap((c) => [c.key, ...(c.previousKeys ?? [])]));
  return items.map((item) => {
    const key = priorPackKey(item);
    return key && !reserved.has(key)
      ? { ...item, previousKeys: [...(item.previousKeys ?? []), key] }
      : item;
  });
}

/** @param items - Installed cards, in pack order.
 * @returns Preferred performer for the shortcut, retaining an old rig if it is the only one. */
export function animationCard(items: readonly Card[]): Card | undefined {
  const current = items.filter((item) => item.rigged && !item.deprecated);
  return current.find((item) => item.featured) ?? current[0] ?? items.find((item) => item.rigged);
}

type Loader = () => Promise<{ default: readonly GalleryBuilder[] }>;

/** @param slug - Stable pack directory key. @returns The display name used on filters and cards. */
export function packName(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** @param item - Installed builder with optional earlier file schemas.
 * @param data - Parsed settings file, including its version and builder key.
 * @returns A complete current draft. File version identifies the envelope,
 * so only an exact historical set of keys can identify an earlier schema.
 * Validate its original domains before adding defaults, then validate again
 * against the installed controls. Worker inputs and edits never migrate. */
export function readSettings(item: Card, data: unknown): GalleryValues {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    Object.keys(data).length !== 3 ||
    !("builder" in data) ||
    !acceptsKey(item, data.builder) ||
    !("version" in data) ||
    data.version !== 1 ||
    !("values" in data)
  )
    throw Error("Choose a settings file for this builder.");
  return admitGalleryHandoff(item, data.values);
}

/** An explicitly transferred draft may match the source-only representation's
 * exact declared schema. Ordinary worker/edit inputs never auto-migrate. */
export function admitGalleryHandoff(item: Pick<GalleryBuilder, "fields" | "previousSettings">, values: unknown): GalleryValues {
  if (item.previousSettings && values && typeof values === "object" && !Array.isArray(values)) {
    const count = Object.keys(values).length;
    const previous = item.previousSettings.find(
      (schema) =>
        schema.fields.length === count &&
        schema.fields.every(({ key }) => Object.hasOwn(values, key)),
    );
    if (previous) {
      const old = checkedValues(previous, values);
      const retained = Object.fromEntries(
        Object.entries(old).filter(([key]) => !previous.retired?.includes(key)),
      );
      return checkedValues(item, { ...previous.additions, ...retained });
    }
  }
  return checkedValues(item, values);
}

/** @param packs - Trusted, build-time module discovery, never a URL or importer from a user.
 * @param preloads - Optional development-only family roots, indexed by sibling module path.
 * @returns The private callable lookup and a cloneable catalog. A broken pack cannot erase the others. */
export async function discover(
  packs: Readonly<Record<string, Loader>>,
  preloads?: Readonly<Record<string, () => Promise<unknown>>>,
) {
  const builders = new Map<string, GalleryBuilder>();
  const items: Card[] = [],
    warnings: string[] = [];
  const entries = Object.entries(packs).sort(([a], [b]) => a.localeCompare(b));
  // In Vite development each import fans out to a graph of native ESM fetches.
  // Launching every graph together can exhaust Chromium's request queue and
  // hide a whole pack for the lifetime of this worker. Three rolling lanes
  // keep independent packs in flight without waiting at a batch barrier.
  // Dev serves native modules: even one oversized pack's second wave
  // can overlap the next pack's whole graph. Share the same admission
  // loop but serialize the dev imports. Bundles keep all three lanes.
  const lanes = preloads ? 1 : 3;
  const pending = entries.entries();
  const results: PromiseSettledResult<Awaited<ReturnType<Loader>>>[] = [];
  await Promise.all(
    Array.from({ length: Math.min(lanes, entries.length) }, async () => {
      // The claim is synchronous, before the first await. Only this lane can
      // finish this slot; validation below still resolves aliases in path order.
      for (const [index, [path, load]] of pending) {
        try {
          // One native import may itself fan out into hundreds of requests.
          // Warm a pack's own shared roots first; the subsequent gallery import
          // reuses those ESM instances. A preload failure is a pack failure.
          const preload = preloads?.[path.replace(/\.ts$/u, ".preload.ts")];
          if (preload) await preload();
          results[index] = { status: "fulfilled", value: await load() };
        } catch (reason) {
          // Synchronous loader faults and rejected dynamic imports are local
          // to this pack. Keep the established warning, not a raw module URL.
          results[index] = { status: "rejected", reason };
        }
      }
    }),
  );
  results.forEach((result, i) => {
    const pack = entries[i]?.[0].split("/").at(-2) ?? "";
    if (
      result.status === "rejected" ||
      !Array.isArray(result.value.default) ||
      !result.value.default.length
    ) {
      warnings.push("Could not load pack " + pack);
      return;
    }
    const available: readonly GalleryBuilder[] = result.value.default;
    for (const builder of available) {
      const key = pack + "/" + builder.id;
      try {
        if (
          !galleryKey.test(key) ||
          builders.has(key) ||
          !builder.name ||
          !builder.description ||
          !builder.presets.length ||
          !builder.category ||
          typeof builder.build !== "function"
        )
          throw Error("Incomplete or duplicate builder");
        if (
          (builder.equipDefaultsOnOpen !== undefined &&
            (builder.equipDefaultsOnOpen !== true ||
              !builder.equipmentBody ||
              !builder.equipmentDefaults?.length)) ||
          (builder.equipmentWearableTag !== undefined &&
            (!builder.equipmentBody || !/^[a-z0-9-]+$/u.test(builder.equipmentWearableTag)))
        )
          throw Error("Invalid equipment starter or source restriction.");
        const names = new Set<string>();
        for (const field of builder.fields) {
          if (names.has(field.key) || !field.key || field.key === "__proto__")
            throw Error("Invalid field name");
          names.add(field.key);
        }
        for (const field of builder.fields) {
          for (const clause of field.visibleWhen ?? []) {
            if (Object.keys(clause).some((k) => !names.has(k) || !clause[k]?.length))
              throw Error("Unknown or empty visibility condition for " + field.key);
          }
        }
        for (const preset of builder.presets) {
          if (!preset.name || !preset.description) throw Error("Incomplete example");
          checkedValues(builder, preset.values);
        }
        // Independent revisions can add the same number of controls. Only
        // the exact key set identifies a file, never cardinality or ordering.
        const signatures = new Set([JSON.stringify([...names].sort())]);
        for (const previous of builder.previousSettings ?? []) {
          const keys = new Set(previous.fields.map((field) => field.key));
          const signature = JSON.stringify([...keys].sort());
          const retired = new Set(previous.retired ?? []);
          if (
            !keys.size ||
            signatures.has(signature) ||
            retired.size !== (previous.retired?.length ?? 0) ||
            [...retired].some((k) => !keys.has(k) || names.has(k)) ||
            keys.size !== previous.fields.length ||
            previous.fields.some((field) => !names.has(field.key) && !retired.has(field.key))
          )
            throw Error("Invalid or ambiguous previous settings schema");
          signatures.add(signature);
          checkedValues(
            { fields: builder.fields.filter((field) => !keys.has(field.key)) },
            previous.additions,
          );
        }
        const { id, name, description, category, fields, presets, tags, heavy } = builder;
        items.push({
          key,
          pack,
          id,
          name,
          description,
          category,
          fields,
          presets,
          tags,
          heavy: !!heavy,
          ...lifecycle(pack, builder.deprecated),
          ...(typeof builder.buildGeometry === "function" ? { geometryQuality: true } : {}),
          ...(typeof builder.buildInspection === "function"
            ? {
                hasInspectionMaps: true,
                ...(builder.inspectionMapsLod && { inspectionMapsLod: builder.inspectionMapsLod }),
              }
            : {}),
          ...(builder.equipmentBody
            ? {
                acceptsEquipment: true as const,
                equipmentOmitFields: builder.equipmentOmitFields ?? [],
                equipmentDefaults: builder.equipmentDefaults ?? [],
                ...(builder.equipmentWearableTag
                  ? { equipmentWearableTag: builder.equipmentWearableTag }
                  : {}),
                ...(builder.equipDefaultsOnOpen === true
                  ? { equipDefaultsOnOpen: true as const }
                  : {}),
              }
            : {}),
          ...(builder.rigged === true ? { rigged: true } : {}),
          featured: !!builder.featured,
          ...(builder.previousSettings ? { previousSettings: builder.previousSettings } : {}),
          ...(builder.presetSheet ? { presetSheet: builder.presetSheet } : {}),
          ...(builder.previewImage ? { previewImage: builder.previewImage } : {}),
        });
        builders.set(key, builder);
      } catch (error) {
        warnings.push(key + " · " + (error instanceof Error ? error.message : "Unavailable"));
      }
    }
  });
  // Resolve renames only after collecting every current key. A former name
  // must never shadow an installed builder or depend on pack load order.
  const owners = new Map<string, string | null>();
  for (const [key, builder] of builders) {
    if (!Array.isArray(builder.previousKeys)) continue;
    for (const old of builder.previousKeys) {
      if (
        typeof old !== "string" ||
        !galleryKey.test(old) ||
        builders.has(old) ||
        owners.has(old)
      ) {
        warnings.push(key + " · Invalid or ambiguous previous key");
        if (typeof old === "string") owners.set(old, null);
      } else owners.set(old, key);
    }
  }
  const cards = items.map((item) => {
    const keys = builders.get(item.key)?.previousKeys;
    if (!Array.isArray(keys)) return item;
    return { ...item, previousKeys: keys.filter((old: string) => owners.get(old) === item.key) };
  });
  return { builders, catalog: { items: archiveAliases(cards), warnings } };
}

export interface Summary {
  readonly vertices: number;
  readonly triangles: number;
  readonly size: readonly number[];
  readonly bytes: number;
}

/** @param flag - Value received from a provider without runtime type information. */
function optionalFlag(flag: unknown): boolean {
  return flag === undefined || typeof flag === "boolean";
}

/** @param model - Output in right-handed metres. @returns Counts and measured extents.
 * Reject bad streams before either the rasterizer or GPU touches an unchecked index. */
export function measure(model: GalleryModel, ultra = false): Summary {
  let vertices = 0,
    triangles = 0,
    bytes = 0;
  const textureBudget = new GallerySurfaceMapBudget(ultra);
  let planarReceiver = false;
  if (!model.meshes.length || model.meshes.length > 4096) throw Error("Invalid part count.");
  for (const mesh of model.meshes) {
    const { positions: p, normals: n, indices: t, colors: c } = mesh;
    const count = p.length / 3;
    vertices += count;
    triangles += t.length / 3;
    bytes += p.byteLength + t.byteLength + (n?.byteLength ?? 0) + (mesh.flow?.byteLength ?? 0);
    bytes += textureBudget.bytes(mesh.surfaceMap, count);
    const frontOnly: unknown = mesh.frontFacesOnly;
    if (
      (frontOnly !== undefined && frontOnly !== true) ||
      !validGalleryStock(mesh) ||
      (mesh.surfaces &&
        mesh.surfaces.some(
          (s) =>
            (s.windowRoom !== undefined &&
              (s.windowOpening === undefined || !isWindowRoom(s.windowRoom))) ||
            (s.windowOpening !== undefined &&
              (mesh.stock !== "glass" ||
                !Number.isInteger(s.windowOpening) ||
                s.windowOpening <= 0 ||
                s.windowOpening > 0xffffff ||
                !Number.isSafeInteger(s.firstIndex) ||
                s.firstIndex < 0 ||
                !Number.isSafeInteger(s.indexCount) ||
                s.indexCount < 6 ||
                s.firstIndex + s.indexCount > t.length)),
        )) ||
      !optionalFlag(mesh.background) ||
      !optionalFlag(mesh.unlit) ||
      (mesh.background && (model.presentation !== "space" || mesh.skin))
    )
      throw Error("Invalid gallery display channel.");
    if (mesh.analyticPaint !== undefined && (!validGalleryAnalyticPaint(mesh.analyticPaint) ||
      mesh.skin || mesh.background || mesh.unlit || mesh.surfaceMap ||
      (mesh.opacity ?? 1) !== 1 || mesh.scatteringShell || mesh.opticalBeam))
      throw Error("Invalid analytical paint domain.");
    const shell: unknown = mesh.scatteringShell;
    if (
      shell !== undefined &&
      (!shell ||
        typeof shell !== "object" ||
        Array.isArray(shell) ||
        !("thickness" in shell) ||
        typeof shell.thickness !== "number" ||
        !("density" in shell) ||
        typeof shell.density !== "number" ||
        !n ||
        mesh.unlit ||
        mesh.background ||
        !Number.isFinite(shell.thickness) ||
        shell.thickness <= 0 ||
        shell.thickness > 0.25 ||
        !Number.isFinite(shell.density) ||
        shell.density < 0 ||
        shell.density > 1)
    )
      throw Error("Invalid scattering shell.");
    const beam: unknown = mesh.opticalBeam;
    if (
      beam !== undefined &&
      (!validGalleryOpticalBeam(beam) || mesh.skin || mesh.background || mesh.scatteringShell ||
        mesh.surfaceMap || !mesh.frontFacesOnly)
    )
      throw Error("Invalid optical beam.");
    const { detail, flow } = mesh;
    if (
      (detail &&
        (!["grain", "fibres", "weave", "laminate", "section"].includes(detail.kind) ||
          (detail.nap !== undefined &&
            (detail.kind !== "fibres" ||
              !Number.isFinite(detail.nap) ||
              detail.nap < 0 ||
              detail.nap > 1)) ||
          !Number.isFinite(detail.strength) ||
          detail.strength < 0 ||
          detail.strength > 1)) ||
      (detail?.kind === "fibres" || detail?.kind === "laminate" || detail?.kind === "section") !==
        !!flow ||
      (flow &&
        (!(flow instanceof Float32Array) ||
          flow.length !== count * galleryFlowStride(detail) ||
          !flow.every(Number.isFinite)))
    )
      throw Error("Invalid material detail or growth chart.");
    if (
      bytes > 64 * 1024 * 1024 ||
      !count ||
      !Number.isInteger(count) ||
      !t.length ||
      t.length % 3 ||
      (n && n.length !== p.length) ||
      (c && c.length !== count * 4) ||
      n?.some((x) => !Number.isFinite(x)) ||
      c?.some((x) => !Number.isFinite(x))
    )
      throw Error("Invalid or oversized vertex stream.");
    for (const index of t) if (index >= count) throw Error("Triangle outside vertex stream.");
    if (p.some((value) => !Number.isFinite(value))) throw Error("Non-finite position.");
    if (mesh.planarReflection !== undefined) {
      if (planarReceiver || model.presentation || model.rig || model.fracture ||
        model.mechanisms?.controls.length || !galleryPlanarReflection(mesh))
        throw Error("Invalid planar reflection receiver.");
      planarReceiver = true;
    }
  }
  // rigBuffers also charges shared vertex colours, including on rigid
  // models. Count their backing store once here, not per view above.
  for (const buffer of rigBuffers(model.rig, model.meshes, 64 * 1024 * 1024 - bytes))
    bytes += buffer.byteLength;
  const { size } = measureModel(model);
  if (!size.some((x) => x > 0)) throw Error("Empty model bounds.");
  return { vertices, triangles, bytes, size };
}

/** @param items - Installed builders. @returns A varied front page with the next light object
 * from each pack before repeating a pack. No object or pack names participate in ranking. */
export function curated(items: readonly Card[]): Card[] {
  const order = new Map<string, number>();
  return items
    .map((item) => {
      const group = item.pack + String(!!item.heavy) + String(!!item.deprecated);
      const rank = order.get(group) ?? 0;
      order.set(group, rank + 1);
      return { item, rank };
    })
    .sort(
      (a, b) =>
        Number(!!a.item.deprecated) - Number(!!b.item.deprecated) ||
        Number(!!a.item.heavy) - Number(!!b.item.heavy) ||
        a.rank - b.rank ||
        Number(!!b.item.featured) - Number(!!a.item.featured) ||
        b.item.fields.length - a.item.fields.length,
    )
    .map(({ item }) => item);
}

/** @param item - One builder. @param query - Every space-separated token can match a different field.
 * @returns Whether the local descriptor or its examples mention the requested words. */
export function matches(item: Card, query: string): boolean {
  const text = [
    item.name,
    item.description,
    item.key,
    item.category,
    item.deprecated ? "deprecated" : "",
    ...item.tags,
    ...item.presets.flatMap((p) => [p.name, p.description]),
    ...item.fields.flatMap((f) => [
      f.label,
      f.help,
      f.group,
      ...(f.kind === "select" ? f.options.map((o) => o.label) : []),
    ]),
  ]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/u)
    .every((token) => text.includes(token));
}
