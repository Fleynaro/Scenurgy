import type { SiteBatch, SiteDetail, SiteGeometry, SiteMaterial, SitePartRange } from "./stream";
import { siteOwnerLimit } from "../../site/lattice";

/** Object identity, not this descriptor, joins a binding to one live restoration.
 * A harness/host supplies authority; this module only compares ordinal evidence. */
export interface StockWitness {
  readonly id: string;
  readonly row: number;
  readonly provider: string;
  readonly digest: string;
}
export interface OrdinalSource {
  readonly catalog: string;
  readonly detail: SiteDetail;
  readonly size: number;
  readonly cellSize: number;
  /** In placement order, not alphabetical order or issuance order. */
  readonly placed: readonly StockWitness[];
}
/** Precondition: wire allocation, indices and attribute streams already validated. */
export type Delivered = Pick<SiteGeometry, "coverage" | "detail" | "nextSurface"> & {
  readonly owners: readonly { readonly id: string }[];
  readonly batches: readonly Pick<SiteBatch, "material" | "parts" | "indices">[];
};
type Run = Pick<SitePartRange, "owner" | "part"> & { faceCount: number };
type Cursor = { readonly runs: Run[]; at: number; used: number };

/** One proof for one detail. Does not inspect or authenticate positions, unowned
 * terrain, native hierarchy or collision. Never use a reply as its own oracle.
 * @param source - Private immutable identity of verified World, kit and binding rows.
 * @param allowance - Logical metadata budget, not an estimate of total JS heap. */
export function siteOrdinals(source: OrdinalSource, allowance: number) {
  let phase: "record" | "read" | "closed" = "record";
  const fail = (why: string): never => {
    phase = "closed";
    throw Error("Site attribution: " + why);
  };
  let bytes = 0;
  const charge = (n: number) => {
    bytes += n;
    if (!Number.isSafeInteger(bytes) || bytes > allowance) fail("budget");
  };
  if (
    !Number.isSafeInteger(allowance) ||
    allowance < 0 ||
    source.placed.length > siteOwnerLimit ||
    !source.catalog ||
    !Number.isInteger(source.size) ||
    source.size <= 0 ||
    !Number.isFinite(source.cellSize) ||
    source.cellSize <= 0
  )
    fail("scope");
  const owners = new Map<StockWitness, Map<SiteMaterial, Run[]>>();
  const names = new Set<string>();
  for (const binding of source.placed) {
    const { id, row, provider, digest } = binding;
    if (
      !id ||
      !provider ||
      !digest ||
      names.has(id) ||
      !Number.isInteger(row) ||
      row < 0 ||
      row >= source.size
    )
      fail("binding");
    charge(64 + 2 * (id.length + provider.length + digest.length));
    owners.set(binding, new Map());
    names.add(id);
  }
  /** @param binding - Exact descriptor, not just a matching label.
   * @param detail - Surveyed level. @param material - Physical batch family.
   * @param run - Measured post-fan faces in this owner's local stream. */
  function record(binding: StockWitness, detail: SiteDetail, material: SiteMaterial, run: Run) {
    const byMaterial = owners.get(binding);
    if (
      phase !== "record" ||
      !byMaterial ||
      detail !== source.detail ||
      run.owner !== binding.id ||
      !run.part ||
      !Number.isSafeInteger(run.faceCount) ||
      run.faceCount <= 0
    )
      return fail("source");
    const rows: Run[] = byMaterial.get(material) ?? [];
    // The extent observer is called per polygon. Mirror SiteMesh's coalescing
    // before charging so a tessellated surface does not expand into thousands
    // of metadata records. No source triangle or mesh is retained.
    const last = rows.at(-1);
    if (last?.part === run.part) {
      last.faceCount += run.faceCount;
      if (!Number.isSafeInteger(last.faceCount)) return fail("overflow");
      return;
    }
    // Charge one bounded row, including its temporary band reference. Do not
    // retain the measured array, typed streams or provider's mutable row.
    charge(48 + 2 * (run.part.length + binding.id.length));
    rows.push({ owner: binding.id, part: run.part, faceCount: run.faceCount });
    byMaterial.set(material, rows);
  }
  /** @returns Single-use cursors. Failed observations may not be retried against a shorter stream. */
  function seal() {
    if (phase !== "record" || [...owners.values()].some((m) => !m.size)) return fail("incomplete");
    phase = "read";
    let begin = 0,
      end = 0,
      resume = 0;
    const streams = new Map<SiteMaterial, Cursor>();
    /** @param current - Original frozen scope. @param firstSurface - Dispatched surface cursor.
     * @param chunk - Structurally checked, already correlated response. */
    function accept(current: OrdinalSource, firstSurface: number, chunk: Delivered) {
      const c = chunk.coverage;
      if (
        phase !== "read" ||
        current !== source ||
        chunk.detail !== source.detail ||
        c.size !== source.size ||
        c.cellSize !== source.cellSize ||
        begin !== c.firstRow ||
        !Number.isInteger(c.endRow) ||
        c.endRow <= begin ||
        c.endRow > source.size ||
        firstSurface !== resume ||
        (resume && c.endRow !== end)
      )
        return fail("strip");
      if (resume === 0) {
        end = c.endRow;
        // Material batching reorders different draws. Within a material it
        // preserves the original placement order filtered to this exact band.
        for (const [binding, materials] of owners) {
          if (binding.row < begin || binding.row >= end) continue;
          for (const [material, ranges] of materials) {
            const strand: Cursor = streams.get(material) ?? { runs: [], at: 0, used: 0 };
            for (const range of ranges) strand.runs.push(range);
            streams.set(material, strand);
          }
        }
      }
      const seen = new Set<string>();
      for (const batch of chunk.batches) {
        const s = streams.get(batch.material);
        let ordinal = 0;
        for (const r of batch.parts) {
          if (r.firstFace !== ordinal || !Number.isSafeInteger(r.faceCount) || r.faceCount <= 0)
            return fail("partition");
          ordinal += r.faceCount;
          if (r.owner === null) {
            // The ground prefix ends when this draw starts a stock owner.
            if (s && (s.at || s.used)) return fail("interleaved");
            continue;
          }
          if (!s) return fail("material");
          seen.add(r.owner);
          let pending = r.faceCount;
          while (pending) {
            const wanted = s.runs[s.at];
            if (!wanted || r.owner !== wanted.owner || r.part !== wanted.part) return fail("label");
            const take = Math.min(pending, wanted.faceCount - s.used);
            pending -= take;
            s.used += take;
            if (s.used === wanted.faceCount) {
              s.at++;
              s.used = 0;
            }
          }
        }
        if (ordinal * 3 !== batch.indices.length) return fail("indices");
      }
      for (const { id } of chunk.owners) if (!seen.delete(id)) return fail("owner");
      if (seen.size) return fail("owner");
      if (chunk.nextSurface !== undefined) {
        if (
          end - begin !== 1 ||
          !Number.isSafeInteger(chunk.nextSurface) ||
          chunk.nextSurface <= firstSurface
        )
          return fail("continuation");
        resume = chunk.nextSurface;
        return;
      }
      for (const s of streams.values()) if (s.at !== s.runs.length) return fail("short");
      streams.clear();
      begin = end;
      resume = 0;
    }
    /** @param current - The same source after the final async boundary. */
    function finish(current: OrdinalSource) {
      if (phase !== "read" || source !== current || begin !== source.size || resume)
        return fail("unfinished");
      phase = "closed";
      owners.clear();
    }
    return { accept, finish, bytes };
  }
  return { record, seal };
}
