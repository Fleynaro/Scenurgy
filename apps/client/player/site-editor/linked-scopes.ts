import type { ConstraintDraft } from "@scenurgy/contracts";
import { layers } from "./sketch";
import type { SiteSketch, SiteLayer, ZoneField } from "@scenurgy/settlement-pack";

/** A population's quantity and named members form a single authoring cluster. */
interface PopulationCluster {
  readonly rows: Set<string>;
  readonly members: Set<string>;
}

/** @param rows - Admitted source constraints.
 * @returns Only direct hard population declarations and their named members.
 * Nested terms and other uses of these names are not editable membership. */
function populationClusters(rows: readonly ConstraintDraft[]) {
  const groups = new Map<string, PopulationCluster>();
  for (const { id, op, strength, args } of rows) {
    if (strength !== undefined && strength !== "hard") continue;
    if (
      op !== "site:count" &&
      op !== "site:density" &&
      op !== "site:coverage" &&
      op !== "site:include"
    )
      continue;
    const [role, member] = args;
    if (!role || typeof role !== "object" || !("ref" in role) || role.path) continue;
    let group = groups.get(role.ref);
    if (!group) {
      group = { rows: new Set(), members: new Set() };
      groups.set(role.ref, group);
    }
    group.rows.add(id);
    if (
      op === "site:include" &&
      member &&
      typeof member === "object" &&
      "ref" in member &&
      !member.path
    )
      group.members.add(member.ref);
  }
  return groups;
}

/** @param rows - Already admitted full source, before partition.
 * @param editable - IDs from compiling the candidate sketch.
 * @returns Existing rows to keep together in the lossless linked layer.
 * Keeping an editable include without its linked quantity would create an
 * invalid intermediate sketch. Keep the whole affected cluster instead of
 * inventing a count, dropping a member, or flattening distinct bounds. */
export function retainPopulationDependencies(
  rows: readonly ConstraintDraft[],
  editable: ReadonlySet<string>,
): ReadonlySet<string> {
  const keep = new Set<string>();
  for (const { rows: cluster, members } of populationClusters(rows).values()) {
    if (!members.size || ![...cluster].some((id) => !editable.has(id))) continue;
    for (const id of cluster) keep.add(id);
  }
  return keep;
}

/** @param extra - Already re-admitted predicates owned by the structured editor.
 * @param sketch - The independently verified editable subset. @returns A read-only
 * projection for map review. Direct hard assignments can be disclosed without
 * re-authoring them. Soft requirements are not locks or geometry conflicts. */
export function linkedScopes(extra: readonly ConstraintDraft[] = [], sketch?: SiteSketch) {
  const roles = new Map<string, Set<string>>();
  const terrain = new Map<string, Set<string>>();
  const fields: ZoneField[] = [];
  const bridges = new Set<string>();
  const paths: SiteSketch["links"][number][] = [];
  const riverUsers = new Set<string>();
  const populations = new Set<string>();
  const populationRoles = new Map<string, SiteSketch["items"][number]["form"]>();
  if (sketch) {
    const forms = new Map(sketch.items.map(({ id, form }) => [id, form]));
    for (const [group, { members }] of populationClusters(extra)) {
      if (!members.size) continue;
      populations.add(group);
      for (const id of [group, ...members]) {
        const form = forms.get(id);
        if (form) populationRoles.set(id, form);
      }
    }
  }
  /** @param next - Proposed editable fields. A linked member is still the
   * same typed role while unrelated paint or an independent object changes.
   * Keep exact declarations in the linked source, not as duplicate controls. */
  const protectPopulations = (next: SiteSketch) => {
    if (!populationRoles.size) return;
    const items = new Map(next.items.map((item) => [item.id, item]));
    for (const [id, form] of populationRoles)
      if (items.get(id)?.form !== form)
        throw Error(
          "Edit the linked population before renaming, removing or changing one of its roles.",
        );
    for (const id of populations) {
      const item = items.get(id);
      if (item && (item.amount || item.density || item.coverage || item.include))
        throw Error("Edit this count and its named members in Linked requirements first.");
    }
  };
  for (const { op, strength, args } of extra) {
    if (strength !== undefined && strength !== "hard") continue;
    const [subject, target, via] = args;
    // Only display a direct hard scalar with a managed polygon. Its
    // custom predicate ID and precise wire spelling belong to the joined
    // document; never put this projection into the editable field.
    if (
      op === "strata:field" &&
      typeof subject === "object" &&
      "shape" in subject &&
      typeof target === "string" &&
      Object.hasOwn(layers, target) &&
      typeof via === "number"
    ) {
      const zone = sketch?.zones?.find((z) => "zone." + z.id === subject.shape);
      if (zone) fields.push({ zone: zone.id, layer: target as SiteLayer, value: via });
      continue;
    }
    // A structured route can refer to a field-owned crossing. Do not
    // permit the map to drop a participating role or its required bridge,
    // or turn a custom predicate into an editable field with a new ID.
    if (
      op === "traverse:via" &&
      typeof via === "string" &&
      typeof subject === "object" &&
      "ref" in subject &&
      !subject.path &&
      typeof target === "object" &&
      "ref" in target &&
      !target.path &&
      sketch?.features?.some((f) => f.id === via)
    ) {
      paths.push({ from: subject.ref, to: target.ref, kind: "connect", distance: 1, via });
      riverUsers.add(via);
      continue;
    }
    if (!target || typeof target !== "object" || !("shape" in target)) continue;
    const zone = sketch?.zones?.find((z) => "zone." + z.id === target.shape);
    if (!zone) continue;
    if (op === "site:inside" && typeof subject === "object" && "ref" in subject && !subject.path) {
      const set = roles.get(subject.ref) ?? new Set<string>();
      set.add(zone.id);
      roles.set(subject.ref, set);
    } else if (
      typeof subject === "string" &&
      (op === "district:contains" || op === "district:through" || op === "district:cross") &&
      sketch?.features?.some((f) => f.id === subject)
    ) {
      const set = terrain.get(subject) ?? new Set<string>();
      set.add(zone.id);
      terrain.set(subject, set);
      if (op === "district:cross") bridges.add(subject);
    }
  }
  const merge = <T extends { readonly id: string; readonly zones?: readonly string[] }>(
    item: T,
    map: ReadonlyMap<string, ReadonlySet<string>>,
  ): T => {
    const locked = map.get(item.id);
    return locked ? { ...item, zones: [...new Set([...(item.zones ?? []), ...locked])] } : item;
  };
  const field = (zone: string, layer: SiteLayer) =>
    fields.some((r) => r.zone === zone && r.layer === layer);
  return {
    field,
    population: (id: string) => populations.has(id),
    protectPopulations,
    role: (id: string, zone: string) => !!roles.get(id)?.has(zone),
    area: (id: string, zone: string) => !!terrain.get(id)?.has(zone),
    crossing: (id: string) => bridges.has(id),
    routed: (id: string) => riverUsers.has(id),
    project: (state: SiteSketch): SiteSketch => {
      if (!roles.size && !terrain.size && !paths.length && !fields.length) return state;
      return {
        ...state,
        ...(fields.length && { zoneFields: [...(state.zoneFields ?? []), ...fields] }),
        ...(paths.length && { links: [...state.links, ...paths] }),
        items: state.items.map((item) => merge(item, roles)),
        ...(state.features && {
          features: state.features.map((f) => ({
            ...merge(f, terrain),
            ...(bridges.has(f.id) && { crossing: true }),
          })),
        }),
      };
    },
    // Refuse edits before they leave a dangling reference that prevents the catalog
    // itself from opening. Numeric snapshots still go through full host admission.
    protect: (next: SiteSketch) => {
      protectPopulations(next);
      if (
        fields.length &&
        (fields.some((r) => !next.zones?.some((z) => z.id === r.zone)) ||
          next.zoneFields?.some((r) => field(r.zone, r.layer)))
      )
        throw Error("Change the linked default in the structured editor first.");
      if (paths.length) {
        const available = new Set(next.items.map((i) => i.id));
        for (const { from, to, via } of paths) {
          if (
            !via ||
            !available.has(from) ||
            !available.has(to) ||
            !next.features?.some((f) => f.id === via && (f.crossing || bridges.has(via)))
          )
            throw Error(
              "Update this route in the structured editor before removing either endpoint or its bridge.",
            );
        }
      }
      for (const [assignments, entries] of [
        [roles, next.items],
        [terrain, next.features ?? []],
      ] as const)
        for (const [id, regions] of assignments)
          if (
            !entries.some((r) => r.id === id) ||
            [...regions].some((zone) => !next.zones?.some((d) => d.id === zone))
          )
            throw Error("Change the linked requirement in the structured editor first.");
    },
  };
}
export type LinkedScopes = ReturnType<typeof linkedScopes>;
