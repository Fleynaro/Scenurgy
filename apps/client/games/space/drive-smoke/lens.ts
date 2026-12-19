import { emissionRating, type GalleryEmissionControl, type GalleryMesh } from "@scenurgy/asset-sdk";
import type { FlightExhaust } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { parseLocalId } from "@scenurgy/contracts";
import { sliceDrawRanges } from "../../../gallery/interactions/partition";
import { outletLimit } from "./policy";

type Range = NonNullable<GalleryMesh["surfaces"]>[number];
export type LensDraw = { readonly mesh: GalleryMesh; readonly outlet?: number };
const admitted = new WeakMap<GalleryMesh, WeakMap<readonly FlightExhaust[], readonly LensDraw[]>>();
// Legacy draws have no construction slot. This typed token exists only in
// the internal indexing pass; never export it as authored paint ownership.
const unboundSlot = parseLocalId("unmapped-drive-stock", "/space/drive-smoke/internal-slot");

function bell(x: number,y: number,z: number,outlets: readonly FlightExhaust[]) {
  let index = -1, best = Infinity;
  for (let i = 0; i < Math.min(outletLimit,outlets.length); i++) {
    const b = outlets[i];
    if (!b || !(b.radius > 0)) continue;
    const dx = x-b.position[0], dy = y-b.position[1], dz = z-b.position[2];
    const axial = dx*b.direction[0] + dy*b.direction[1] + dz*b.direction[2];
    // Choose only indexed glass close to a demonstrated aperture. Do not
    // manufacture a circuit for hull material or throw it onto the next bell.
    const reach = Math.max(0.06,0.74*b.radius), width = 1.32*b.radius;
    const radial = dx*dx + dy*dy + dz*dz - axial*axial;
    if (Math.abs(axial)>reach || radial>width*width) continue;
    const score = radial/(width*width) + (axial/reach)**2;
    if (score < best) { best = score; index = i; }
  }
  return index;
}

/** @param source - One already-bound rated emission draw, never a skin.
 * @param control - Its original brightness paint/slot constraints.
 * @param outlets - Optical samples on this exact appearance/LOD.
 * @returns Independent lit draws only where bells mask different indexed
 * triangles. All topology, normals, UVs and source semantics stay intact.
 * Repeated craft of one build share immutable fragment streams. */
export function driveLenses(source: GalleryMesh, control: GalleryEmissionControl,
  outlets: readonly FlightExhaust[]): readonly LensDraw[] {
  const memo = admitted.get(source) ?? new WeakMap<readonly FlightExhaust[],readonly LensDraw[]>();
  const old = memo.get(outlets);
  if (old) return old;
  const authored = source.surfaces?.length ? source.surfaces : undefined;
  const raw: readonly Range[] = authored ??
    [{ part:source.part, slot:unboundSlot, firstIndex:0, indexCount:source.indices.length }];
  const byBell = new Map<number,Range[]>();
  const pos = source.positions, ix = source.indices;
  for (const span of raw) {
    const key = span.sourcePart ?? span.part;
    const rated = control.parts.includes(key) && emissionRating(control,source,authored ? span.slot : undefined);
    for(let at = span.firstIndex; at < span.firstIndex + span.indexCount; at += 3) {
      const j = Number(ix[at])*3, k = Number(ix[at+1])*3, n = Number(ix[at+2])*3;
      const who = rated ? bell(
        (Number(pos[j])+Number(pos[k])+Number(pos[n]))/3,
        (Number(pos[j+1])+Number(pos[k+1])+Number(pos[n+1]))/3,
        (Number(pos[j+2])+Number(pos[k+2])+Number(pos[n+2]))/3, outlets) : -1;
      let groups = byBell.get(who);
      if (!groups) { groups=[];byBell.set(who,groups); }
      const prior = groups.at(-1);
      if (prior && prior.firstIndex>=span.firstIndex && prior.firstIndex+prior.indexCount===at)
        groups[groups.length-1] = { ...prior,indexCount:prior.indexCount+3 };
      else groups.push({ ...span,firstIndex:at,indexCount:3 });
    }
  }
  const result = Array.from(byBell.entries(),([outlet,ranges]) => {
    let mesh = source;
    if (byBell.size !== 1) {
      const compact = sliceDrawRanges(source,ranges,source.part);
      if (authored) mesh = compact;
      else {
        // Preserve batch-level legacy ratings even after splitting triangles.
        const { surfaces: _internalRanges, ...unslotted } = compact;
        mesh = unslotted;
      }
    }
    return {mesh, ...(outlet>=0 && {outlet})};
  });
  memo.set(outlets,result);
  admitted.set(source,memo);
  return result;
}
