import type { GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import type { MechanismControl, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { Look } from "../wardrobe";

/** A handoff is a physical detail-field edit of the resident object. The
 * token is local to the viewer: a preset, history entry, file or prompt
 * cannot opt in just by happening to differ in its LOD field alone. */
export interface DetailEdit {
  readonly resident: Look;
  /** Exact geometry field from the installed provider schema. */
  readonly field: string;
  readonly values: GalleryValues;
}

/** @param old - Last successful build in this viewer.
 * @param next - Exact submitted draft, not the current inspector values.
 * @param edit - Trusted detail-field gesture that produced the draft.
 * @returns Whether the outfit and every construction input are still the
 * same. A deliberate rebuild (even a byte-identical one) is a new instance. */
export function sameInstanceDetail(old: Look, next: Look, edit?: DetailEdit): boolean {
  if (
    edit?.resident !== old ||
    edit.values !== next.values ||
    old.key !== next.key ||
    old.outfit !== next.outfit ||
    old.values[edit.field] === undefined ||
    next.values[edit.field] === undefined ||
    old.values[edit.field] === next.values[edit.field]
  )
    return false;
  const keys = Object.keys(old.values);
  return (
    keys.length === Object.keys(next.values).length &&
    keys.every((k) => k === edit.field || old.values[k] === next.values[k])
  );
}

/** @param draws - Actual worker partitions. Only semantic owners of visible
 * triangle ranges count. A material group name is not a surviving child. */
export function displayedOwners(draws: readonly { source: GalleryMesh }[]): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const { source } of draws) {
    if (source.background || source.skin || source.indices.length < 3) continue;
    if (source.surfaces?.length) {
      for (const range of source.surfaces)
        if (range.indexCount >= 3) ids.add(range.sourcePart ?? range.part);
    } else ids.add(source.part);
  }
  return ids;
}

/** @param operation - One admitted operation, independent of source key order.
 * @returns Only coefficients that affect the model-space transform. */
function coefficients(operation: MechanismOutput) {
  // Full-range and implicit phases are identical; partial phases are not.
  // If only their endpoints matched, the second draw would incorrectly
  // inherit the first draw's timing during a compound actuator stroke.
  const phase = operation.phase ?? [0, 1];
  switch (operation.kind) {
    case "translate":
      return [operation.kind, phase, operation.delta];
    case "axialScale":
      return [
        operation.kind,
        phase,
        operation.anchor,
        operation.axis,
        operation.initialScale,
        operation.finalScale,
      ];
    case "hinge":
      return [operation.kind, phase, operation.pivot, operation.axis, operation.radians];
  }
}

export type Routes = ReadonlyMap<string, string>;

/** @param command - Certified control; deliberately preserve the ordered
 * transform chain, including phases, axes, anchors and pivots, per owner.
 * @returns Small immutable-by-value proof, never a mesh or vertex buffer. */
export function routes(command: MechanismControl): Routes {
  const all = new Map<string, MechanismOutput[]>();
  for (const output of command.outputs) {
    const chain = all.get(output.part);
    if (chain) chain.push(output);
    else all.set(output.part, [output]);
  }
  return new Map(
    Array.from(all, ([part, chain]) => [part, JSON.stringify(chain.map(coefficients))]),
  );
}

/** @param from - Previous moving owners. @param to - Next moving owners.
 * @param before - Previously drawn owners including stationary parts.
 * @param after - Deferred current inventory, shared across all controls.
 * @returns True for identical bindings or a strict LOD projection. If a
 * bolt vanishes as a mesh its tray may keep moving. If the bolt remains
 * visible but its route disappears it has become static or changed owner:
 * do not keep a pose that would leave the bolt behind. No overlap-only
 * or new sibling substitution is sufficient. */
export function sameProjection(
  from: Routes,
  to: Routes,
  before: ReadonlySet<string>,
  after: () => ReadonlySet<string>,
): boolean {
  if (!from.size || !to.size) return false;
  if (from.size === to.size) {
    for (const [part, chain] of from) if (to.get(part) !== chain) return false;
    return true;
  }
  const current = after();
  const shrinking = from.size > to.size;
  const [full, reduced] = shrinking ? [from, to] : [to, from];
  const [visible, survivors] = shrinking ? [before, current] : [current, before];
  let shared = 0;
  for (const [part, chain] of full) {
    if (!visible.has(part)) return false;
    const reducedChain = reduced.get(part);
    if (reducedChain === undefined) {
      if (survivors.has(part)) return false;
    } else {
      if (!survivors.has(part) || chain !== reducedChain) return false;
      ++shared;
    }
  }
  return shared === reduced.size;
}
