import type { Scene } from "@babylonjs/core/scene";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierSide, insideFrontier } from "@scenurgy/settlement-pack/frontier";
import { mountStaticBank } from "../../../physics/static-banks";
import { frontierBasis } from "../frontier-basis";
import type { FrontierSolids } from "../frontier-contact";
import type { SignedRoadAnchor } from "./anchor";

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** @param centre - Address before taking a local copy. @returns True
 * when the full two-cell halo fits the existing signed address space. */
export function signedWindowCentre(centre: readonly number[]) {
  return (
    centre.length === 2 && centre.every((i) => Number.isSafeInteger(i) && Math.abs(i) < 2 ** 31 - 3)
  );
}

/** @param scene - Single isolated right-handed contact host.
 * @param anchor - Paired host registration. @param channel - One vacant partition.
 * @param base - Exact retained contact receipt. @param centre - Signed centre.
 * @param blocks - All 25 current candidate leases, including retained addresses.
 * @param scope - Private native issue key. @param valid - Current lease fence.
 * @param fence - Optional additional host lifetime and epoch fence.
 * @returns Temporary, isolated bodies and attribution. This is not a supported
 * actor, rendered view, free-space proof or live controller transition.
 * No initial contact is destroyed, rebound or remasked here. */
export function inspectBank(
  scene: Scene,
  anchor: SignedRoadAnchor,
  channel: 1 | 2,
  base: FrontierSolids,
  centre: Cell,
  blocks: readonly FrontierSolids[],
  scope: object,
  valid: (lease: FrontierSolids) => boolean,
  fence?: () => boolean,
) {
  if (
    !anchor.paired ||
    base.cell ||
    !base.solids.length ||
    !valid(base) ||
    !signedWindowCentre(centre) ||
    blocks.length !== 25
  )
    throw Error("Unregistered road window");
  const { field } = anchor;
  const { plan } = field;
  const { origin, shift } = frontierBasis(plan, centre);
  const width = frontierSide * plan.cellSize;
  const expected = new Set<string>();
  for (let z = -2; z <= 2; z++)
    for (let x = -2; x <= 2; x++) expected.add([centre[0] + x, centre[1] + z].join(":"));
  // A v1 bank always inspects the recovered road *and* its host land.
  // A distant complete land-only set is not evidence of this publication.
  if (!expected.has(anchor.cell.join(":"))) throw Error("Off-window road nomination");
  const rows = [];
  // Same visibility radius as the ordinary window; never import a distant
  // original lease into a floating-point frame just because it is parked.
  const reach = (plan.size * plan.cellSize) / 2 + 2.5 * width;
  if (Math.max(Math.abs(origin[0]), Math.abs(origin[1])) <= reach)
    for (const solid of base.solids) rows.push({ ...solid, x: -origin[0], z: -origin[1] });
  for (const block of blocks) {
    const { cell } = block;
    if (
      !cell ||
      !expected.delete(cell.join(":")) ||
      !valid(block) ||
      insideFrontier(field, cell) !== !block.solids.length ||
      !!block.roadBatches !== same(cell, anchor.cell) ||
      !block.armsCovered ||
      (field.growth?.at(cell) && !block.witness)
    )
      throw Error("Incomplete road window");
    // Transform each page exactly once. An integral phase can differ from
    // the nominal centre; a rephased cook already incorporates that delta.
    const offset = frontierBasis(plan, cell).origin;
    for (const solid of block.solids)
      rows.push({ ...solid, x: offset[0] - origin[0], z: offset[1] - origin[1] });
  }
  if (expected.size) throw Error("Missing signed page");
  const retained = [base, ...blocks];
  const current = () => (!fence || fence()) && retained.every(valid);
  const bank = mountStaticBank(scene, scope, channel, rows, current);
  return Object.freeze({ ...bank, origin, shift });
}
