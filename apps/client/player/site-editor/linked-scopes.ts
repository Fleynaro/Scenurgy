import type { ConstraintDraft } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";

/** @param extra - Already re-admitted predicates owned by the structured editor.
 * @param sketch - The independently verified editable subset. @returns A read-only
 * projection for map review. Direct hard assignments can be disclosed without
 * re-authoring them. Soft requirements are not locks or geometry conflicts. */
export function linkedScopes(extra: readonly ConstraintDraft[] = [], sketch?: SiteSketch) {
  const roles = new Map<string, Set<string>>();
  const terrain = new Map<string, Set<string>>();
  const bridges = new Set<string>();
  for (const { op, strength, args } of extra) {
    if (strength !== undefined && strength !== "hard") continue;
    const [subject, target] = args;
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
  return {
    role: (id: string, zone: string) => !!roles.get(id)?.has(zone),
    area: (id: string, zone: string) => !!terrain.get(id)?.has(zone),
    crossing: (id: string) => bridges.has(id),
    project: (state: SiteSketch): SiteSketch => {
      if (!roles.size && !terrain.size) return state;
      return {
        ...state,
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
