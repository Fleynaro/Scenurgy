import type { OpticalSurface } from "@scenurgy/asset-sdk";
import type { SiteBatch, SiteMaterial, SitePartRange } from "./stream";
import type { Delivered } from "./attribution";
import { siteSurfaceBehavior } from "./index";

type Source = {
  readonly material: SiteMaterial;
  readonly opaque: boolean;
  readonly solid: boolean | undefined;
  remaining: number;
};
type Entry = SitePartRange & { readonly opaque: boolean; readonly solid: boolean };
type Binding = {
  readonly material: SiteMaterial;
  readonly runs: ReadonlyMap<number, Entry>;
};

// Only an exact stream joined to a local observation can gain slot policy.
// Terminal readback publishes its joined draw; a private measurement may
// instead inspect its locally emitted stream without transferring it.
const published = new WeakMap<SiteBatch["indices"], Binding>();

/** @param batch - Actual provider draw, not a copy of a page's index data.
 * @param run - Exact half-open attributed range; copying its shape is harmless.
 * @returns Independent mechanical participation and nearest-opaque policy.
 * This is not integrated attenuation, shader alpha or proxy replacement. */
export function siteRangeBehavior(
  batch: Pick<SiteBatch, "material" | "indices">,
  run: SitePartRange,
) {
  const nominal = siteSurfaceBehavior(batch.material, run.part);
  const page = published.get(batch.indices);
  if (!page) return nominal;
  const tag = page.runs.get(run.firstFace);
  if (
    !tag ||
    page.material !== batch.material ||
    run.faceCount !== tag.faceCount ||
    run.owner !== tag.owner ||
    run.part !== tag.part
  )
    throw Error("Stale site optical binding");
  return { solid: tag.solid, opaque: tag.opaque };
}

/** A private supplement to one ordinal receipt. It owns no geometry and
 * publishes nothing until the last page, full ordinal proof and exact join.
 * @param allowance - Combined logical metadata budget, independent of buffers.
 * @param charge - Optional probe accounting for a private synchronous observation.
 * @returns Local survey and delivery hooks. Never exported by the pack. */
export function siteOptics(allowance: number, charge?: (bytes: number) => void) {
  const measured = new Map<string, Map<string, Source>>();
  let bytes = 0;
  const debit = (cost: number) => {
    charge?.(cost);
    bytes += cost;
    if (!Number.isSafeInteger(bytes) || bytes > allowance) throw Error("Site optical budget");
  };
  function observe(
    owner: string,
    material: SiteMaterial,
    part: string,
    n: number,
    optical: OpticalSurface,
    solid?: boolean,
  ) {
    let slots = measured.get(owner);
    if (!slots) {
      debit(48);
      slots = new Map<string, Source>();
      measured.set(owner, slots);
    }
    const opaque = optical.kind === "opaque";
    const slot = slots.get(part);
    if (!slot) {
      debit(48 + 2 * part.length);
      slots.set(part, { material, opaque, solid, remaining: n });
    } else {
      if (slot.opaque !== opaque || slot.material !== material || slot.solid !== solid)
        throw Error("Conflicting site optical slot");
      slot.remaining += n;
    }
  }

  function seal(ordinalBytes: number) {
    debit(ordinalBytes);
    type Page = { readonly order: number; readonly binding?: Binding };
    const pending = new WeakMap<SiteBatch["indices"], Page>();
    let count = 0;
    function accept(chunk: Delivered) {
      if (!measured.size) return;
      for (const { material, parts, indices } of chunk.batches) {
        if (published.has(indices) || pending.has(indices))
          throw Error("Reused site optical stream");
        debit(32);
        const order = count++;
        if (!parts.some((r) => r.owner !== null && measured.get(r.owner)?.has(r.part))) {
          pending.set(indices, { order });
          continue;
        }
        // Preserve all identities within a mixed draw, including independent
        // substrate runs. A missing or renamed slot must never inherit the
        // optics of a different surface just because the material matches.
        const runs = new Map<number, Entry>();
        for (const { owner, part, firstFace, faceCount } of parts) {
          debit(56 + 2 * (part.length + (owner?.length ?? 0)));
          const slot = owner === null ? undefined : measured.get(owner)?.get(part);
          if (slot) {
            if (slot.material !== material || slot.remaining < faceCount)
              throw Error("Wrong site optical membership");
            slot.remaining -= faceCount;
          }
          const nominal = siteSurfaceBehavior(material, part);
          const opaque = slot?.opaque ?? nominal.opaque;
          const solid = slot?.solid ?? nominal.solid;
          runs.set(firstFace, { owner, part, firstFace, faceCount, opaque, solid });
        }
        pending.set(indices, { order, binding: { material, runs } });
      }
    }

    function finish(joined: Delivered) {
      if (!measured.size) return bytes;
      for (const slots of measured.values())
        for (const slot of slots.values())
          if (slot.remaining) throw Error("Missing site optical membership");
      if (joined.batches.length !== count) throw Error("Incomplete site optical join");
      const ready: [SiteBatch["indices"], Binding][] = [];
      for (const [order, batch] of joined.batches.entries()) {
        const issued = pending.get(batch.indices);
        if (!issued || issued.order !== order || published.has(batch.indices))
          throw Error("Wrong site optical join");
        const binding = issued.binding;
        if (!binding) continue;
        if (binding.material !== batch.material || binding.runs.size !== batch.parts.length)
          throw Error("Changed site optical join");
        let end = 0;
        for (const run of batch.parts) {
          const expected = binding.runs.get(end);
          if (
            !expected ||
            run.firstFace !== end ||
            run.faceCount !== expected.faceCount ||
            run.owner !== expected.owner ||
            run.part !== expected.part
          )
            throw Error("Changed site optical range");
          end += run.faceCount;
        }
        if (end * 3 !== batch.indices.length) throw Error("Detached site optical stream");
        ready.push([batch.indices, binding]);
      }
      // All fallible comparisons and aggregate accounting precede publication.
      for (const [indices, binding] of ready) published.set(indices, binding);
      measured.clear();
      return bytes;
    }
    return { accept, finish };
  }
  return { observe, seal };
}
