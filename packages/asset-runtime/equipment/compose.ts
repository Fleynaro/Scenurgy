import {
  canonicalWearableSlots,
  checkedGalleryValues,
  planWearableComposition,
  wearableLayers,
  validateLocalPose,
  type EquipmentBody,
  type GalleryMesh,
  type GalleryModel,
  type OutfitItem,
  type WearableProvider,
  type GalleryValues,
  type EquippedWearable,
} from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { indexSurfaces, maskBody } from "./surfaces";
import { occlude } from "./occlusion";
import { guardJoinOcclusion, joinsWith } from "./join-occlusion";
import { inspectOutfit, isTriple } from "./inspect";
import { rigidMounts } from "./occupied";

/** @param body - Current materialized geometry and socket witnesses.
 * @returns Lookup by stable joint/attachment ID, checked against this body
 * rather than the skeleton of a previous build or an unrelated provider. */
function bindings(body: EquipmentBody) {
  const { rig } = body.model;
  if (
    !Number.isSafeInteger(body.level) ||
    body.level < 0 ||
    (body.model.facts?.LOD !== undefined && body.model.facts.LOD !== body.level) ||
    !(Number.isFinite(body.target.stature) && body.target.stature > 0) ||
    (rig.stature !== undefined && rig.stature !== body.target.stature)
  )
    throw Error("Mismatched equipment body or LOD");
  const palette = new Map(rig.joints.map(({ id }, i) => [id, i]));
  const sockets = new Map(Object.entries(body.target.rig.sockets));
  const anchors = new Map(Object.entries(body.anchors));
  /** @param id - Current skeleton channel. @returns Physical skin index. */
  function joint(id: string) {
    const found = palette.get(id);
    if (found === undefined) throw Error("Missing equipment joint " + id);
    return found;
  }
  /** @param id - Required socket. @returns Bind datum in this skeleton. */
  function anchor(id: string) {
    const point = anchors.get(id),
      socket = sockets.get(id);
    if (!point || !socket) throw Error("Missing equipment anchor " + id);
    validateLocalPose(socket, "/equipment/anchor");
    joint(point.joint);
    if (!isTriple(point.at) || point.at.some((v, i) => v !== socket.position[i]))
      throw Error("Mismatched equipment anchor " + id);
    return point;
  }
  return { joint, anchor };
}

/** @param value - Parameters from a JS caller. @returns Whether it can be merged as settings. */
function isSettingsObject(value: unknown): boolean {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** @param body - One body's admitted slot definitions and target profile.
 * @param providers - Installed trusted geometry implementations.
 * @param items - Explicit pins. No rejected item may disappear silently.
 * @returns The accepted set in physical build order; admission priority
 * resolves constraints before, independently of, outer-layer clearance. */
function admit(
  body: EquipmentBody,
  providers: readonly WearableProvider[],
  items: readonly OutfitItem[],
) {
  if (providers.length > 4096 || items.length > 128)
    throw new ContractFault("BudgetExceeded", "/equipment", "Outfit selection budget exceeded");
  const catalog = new Map<string, WearableProvider>();
  for (const provider of providers) {
    if (catalog.has(provider.id)) throw Error("Duplicate wearable provider " + provider.id);
    catalog.set(provider.id, provider);
  }
  const byId = new Map<string, { provider: WearableProvider; values: GalleryValues; id: string }>();
  const requested = items.map((item): EquippedWearable => {
    const provider = catalog.get(item.provider);
    if (!provider)
      throw new ContractFault(
        "PackageUnavailable",
        "/equipment",
        "Unknown wearable provider " + item.provider,
      );
    const id = item.id ?? provider.id;
    if (typeof id !== "string" || !/^[A-Za-z0-9._:/-]{1,192}$/u.test(id) || byId.has(id))
      throw Error("Invalid or duplicate wearable instance " + id);
    if (item.values !== undefined && !isSettingsObject(item.values))
      throw Error("Invalid wearable values for " + id);
    const values = checkedGalleryValues(provider, { ...provider.defaults, ...item.values });
    byId.set(id, { id, provider, values });
    return {
      instanceId: id,
      item: provider.id,
      provider: provider.provider,
      parameters: values,
      enabled: true,
    };
  });
  const available = new Set(body.slots);
  const slots = (body.slotDefinitions ?? canonicalWearableSlots).filter((s) => available.has(s.id));
  const plan = planWearableComposition(body.target, catalog, requested, slots);
  const diagnostic = plan.diagnostics.find((d) => d.severity === "error");
  if (diagnostic)
    throw new ContractFault(
      "UnsupportedOperation",
      "/equipment",
      diagnostic.itemInstanceId + ": " + diagnostic.message,
    );
  const ordered = plan.accepted
    .map((item) => {
      const binding = byId.get(item.instanceId);
      if (!binding) throw Error("Missing accepted wearable");
      return binding;
    })
    .sort(
      (a, b) =>
        wearableLayers.indexOf(a.provider.layer) - wearableLayers.indexOf(b.provider.layer) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return { ordered, hidden: plan.hiddenBodyRegions };
}

/** Compose one transient SDK body with independent fitted providers. There
 * is no renderer, selection fallback, inventory or World mutation here.
 * @param body - Actual body for one LOD, never a hard-coded mannequin.
 * @param providers - Trusted installed offers; a provider instance must be stateless.
 * @param items - Explicit sparse editor edits. Order is immaterial.
 * @param signal - Optional cancellation fence checked between bounded builds.
 * @returns All-or-nothing model, sharing the original rig and untouched body draws. */
export function composeOutfit(
  body: EquipmentBody,
  providers: readonly WearableProvider[],
  items: readonly OutfitItem[],
  signal?: AbortSignal,
): GalleryModel {
  signal?.throwIfAborted();
  const { ordered, hidden } = admit(body, providers, items);
  const inspect = inspectOutfit(body.model.rig);
  inspect(body.model.meshes, body.target.instanceId);
  const { anchor, joint } = bindings(body);
  const { owners, meshes, scale } = indexSurfaces(body);
  const layers = new Map<string, Set<number>>();
  const depths = new Map<string, number>(),
    masks = new Map<string, number>();
  // Verify every declared prerequisite before the first provider allocates.
  // The depth ledger follows actual surface ownership, not a slot name:
  // two different channels can overlap the same plate or anatomical group.
  const prepared = ordered.map(({ id, provider, values }) => {
    const offsets = new Map<string, number>();
    for (const name of provider.anchors) anchor(name);
    for (const region of provider.coverage) {
      const parts = owners(region);
      let base = 0;
      for (const part of parts) base = Math.max(base, depths.get(part) ?? 0);
      const outer =
        base + (provider.fit.clearance[region] ?? provider.clearance) + provider.thickness;
      if (!Number.isFinite(outer) || outer < base) throw Error("Invalid layer clearance for " + id);
      offsets.set(region, outer);
      if (provider.fit.compression > 0)
        for (const part of parts) {
          const requested = layers.get(part) ?? new Set<number>();
          requested.add(outer);
          layers.set(part, requested);
        }
    }
    for (const [region, depth] of offsets)
      for (const part of owners(region)) depths.set(part, Math.max(depths.get(part) ?? 0, depth));
    const order = wearableLayers.indexOf(provider.layer);
    for (const name of [
      ...(provider.hiddenRegions ?? provider.coverage),
      ...provider.replacesRegions,
    ])
      masks.set(name, order);
    return { id, provider, values, offsets, order };
  });
  const covered = new Set(
    hidden.flatMap((id) => (Object.hasOwn(body.regions, id) ? (body.regions[id] ?? []) : [])),
  );
  const joins = ordered.some(({provider})=>provider.occlusionJoin&&
    ordered.some(other=>joinsWith(provider,other.provider)));
  const exposedBefore=joins?undefined:occlude(body,ordered);
  const fitParts = new Map<WearableProvider, readonly GalleryMesh[]>();
  const outfitDraws: GalleryMesh[] = [];
  const fit = rigidMounts(body, prepared, meshes);
  // One-off support from an explicitly enrolled item, independent of
  // build order. The short-lived cache never enters a model or a save.
  let supports: Map<string, Pick<GalleryMesh, "positions" | "indices">> | undefined;
  const worn = new Map<string, { order: number; draws: readonly GalleryMesh[] }[]>();
  for (const { provider, id, values, offsets, order } of prepared) {
    signal?.throwIfAborted();
    const rigid = fit(provider, id);
    const built = provider.build({
      ...rigid?.context,
      body,
      values,
      joint,
      meshes,
      rigidSupport(slot) {
        if (!body.slots.includes(slot)) return [];
        const result: Pick<GalleryMesh, "positions" | "indices">[] = [];
        for (const neighbor of prepared) {
          const other = neighbor.provider;
          if (neighbor.id === id || !other.rigidSupport || !other.slots.includes(slot)) continue;
          if (other.rigidSupportForTag && !provider.tags.includes(other.rigidSupportForTag)) continue;
          supports ??= new Map();
          const prior = supports.get(neighbor.id);
          if (prior) { result.push(prior); continue; }
          const view = other.rigidSupport(body, neighbor.values);
          const { indices, positions } = view;
          if (!positions.length || positions.length % 3 || !indices.length || indices.length % 3 ||
              !positions.every(Number.isFinite) || indices.some(i => i >= positions.length / 3))
            throw Error("Invalid wearable support from " + neighbor.id);
          supports.set(neighbor.id, view);
          result.push(view);
        }
        return result;
      },
      worn(slot) {
        return (worn.get(slot) ?? []).flatMap(layer => layer.order < order ? layer.draws : []);
      },
      shellScale(draw) {
        const factors = scale(draw, layers);
        if (factors?.some((k) => k < 1 - provider.fit.compression))
          throw Error("Required compression exceeds fit allowance for " + id);
        return factors;
      },
      anchor(name) {
        if (!provider.anchors.includes(name)) throw Error("Undeclared wearable anchor " + name);
        return anchor(name);
      },
      offset(region) {
        const depth = offsets.get(region);
        if (depth === undefined) throw Error("Undeclared wearable coverage " + region);
        return depth;
      },
    });
    signal?.throwIfAborted();
    inspect(built, id);
    const visible = built.filter((mesh) => {
      if (mesh.fitRegion === undefined) return true;
      if (!offsets.has(mesh.fitRegion)) throw Error("Undeclared fitted region " + mesh.fitRegion);
      return (masks.get(mesh.fitRegion) ?? -1) <= order;
    });
    rigid?.verify(visible);
    if(joins)fitParts.set(provider,visible);
    for (const slot of provider.slots) {
      if (!body.slots.includes(slot)) continue;
      const layers = worn.get(slot) ?? [];
      layers.push({ order, draws: visible });
      worn.set(slot, layers);
    }
    for (const mesh of visible) {
      // Slots remain local to one item. Part keys qualify exact pick owners
      // and draw groups alike, even when independently authored names match.
      const prefix = id + "/";
      outfitDraws.push({
        ...mesh,
        part: prefix + mesh.part,
        ...(mesh.surfaces
          ? { surfaces: mesh.surfaces.map((s) => ({ ...s, part: prefix + s.part })) }
          : {}),
      });
    }
  }
  const guard=joins?guardJoinOcclusion(body,fitParts):undefined;
  const exposed=exposedBefore??occlude(body,ordered,guard);
  return {
    ...body.model,
    meshes: [...exposed.flatMap(mesh=>maskBody(mesh,covered)), ...outfitDraws],
    facts: { ...body.model.facts, Equipped: ordered.length, "Hidden body parts": covered.size },
  };
}
