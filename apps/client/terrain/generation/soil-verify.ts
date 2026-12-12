import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { inMouth } from "@scenurgy/nature-pack/landscape";
import type { LandscapeSampler, CaveSite } from "@scenurgy/nature-pack/landscape";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Projection-only. The independent preparation stays in the host realm. */
export interface SoilAuthority {
  readonly landscape: LandscapeSampler;
  readonly coverRecipe: string;
  /** @param name - One bounded operation, not an event per vertex. */
  observe?(name: "terrain.flight.soil.verify"): Pick<OperationObservation, "finish">;
}
interface SoilTile {
  readonly soil: Uint8Array;
  readonly positions: Float32Array;
  readonly cell: SurfaceCell;
  readonly cave: { readonly site: CaveSite } | undefined;
}

/** @param source - Independent prepared host source, never worker metadata.
 * @param tile - Geometry and optional soil protocol with a checked version.
 * @returns The same tight unorm8 stream after verifying every channel and
 * emitted height. Check before installation: a transferred ledger can be
 * structurally valid yet carry another seed, owner, entrance or shore. */
function verify(source: LandscapeSampler, tile: SoilTile): Uint8Array {
  const { soil, positions: p, cell, cave } = tile;
  // Geometry was already bounded by the signed bank decoder, including
  // its one-metre perimeter and four-metre interior transition fans.
  if (!p.length || 3 * soil.length !== 4 * p.length) throw Error("Missing soil attribute");
  const ox = cell.x * surfaceCellMetres,
    oz = cell.z * surfaceCellMetres;
  for (let i = 0, k = 0; i < p.length; i += 3, k += 4) {
    const x = Number(p[i]),
      z = Number(p[i + 2]),
      sample = source.sample(ox + x, oz + z);
    const t = Math.min(1, source.distanceToPreserved(ox + x, oz + z) / 32);
    const blend = cave && inMouth(cave.site, x, z) ? 0 : t * t * (3 - 2 * t);
    if (
      Math.fround(sample.heightMm / 1000) !== p[i + 1] ||
      soil[k] !== Math.round(sample.temperature * 255) ||
      soil[k + 1] !== Math.round(sample.moisture * 255) ||
      soil[k + 2] !== Math.round(sample.saturation * 255) ||
      soil[k + 3] !== Math.round(blend * 255)
    )
      throw Error("Foreign soil attribute");
  }
  return soil;
}

/** @param authority - Independent field resolved by the host.
 * @param tile - Tight streams and the admitted cut; no new geometry.
 * @returns The same bounded bytes after station readback. */
export function checkedSoil(authority: SoilAuthority, tile: SoilTile) {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = authority.observe?.("terrain.flight.soil.verify");
  } catch {
    /* No diagnostic veto. */
  }
  let valid = false;
  try {
    const result = verify(authority.landscape, tile);
    valid = true;
    return result;
  } finally {
    try {
      span?.finish(valid ? "ok" : "error", undefined, {
        "scenurgy.soil.bytes": tile.soil.byteLength,
      });
    } catch {
      /* Preserve the admission outcome. */
    }
  }
}
