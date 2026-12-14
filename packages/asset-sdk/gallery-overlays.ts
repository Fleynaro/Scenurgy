import type { GalleryMesh, GalleryModel } from "./gallery";
import { galleryLensOwners } from "./gallery-light-controls";
import {
  isMechanismAddress,
  isMechanismFraction,
  mechanismAddressKey,
  type MechanismAddress,
} from "./mechanisms";

/** Cold presets can have zero emission (even a substituted dark stock).
 * Store the rated linear multiplier separately, optionally selecting exact
 * construction slots on a shared coating. RGB is the original sRGB hex. */
export interface GalleryEmissionRating {
  readonly material: string;
  readonly emission: number;
  readonly rgb?: number;
  readonly slots?: readonly string[];
}

/** A dimmable material can move with its panel. Only fixed, opt-in
 * installations can additionally drive named practicals on the stage. */
export interface GalleryEmissionControl extends MechanismAddress {
  readonly kind: "emission";
  readonly label: string;
  /** Generated fraction, from dark to rated. Each swatch supplies its own
   * rated emission; a bright central disk need not match its surrounding ring. */
  readonly initial: number;
  readonly durationTicks: number;
  readonly parts: readonly string[];
  /** Optional exact finish keys for owners shared with other displays. */
  readonly materials?: readonly string[];
  /** Alternative to materials: explicit ratings, including off-state stock. */
  readonly ratings?: readonly GalleryEmissionRating[];
  /** IDs of rated stage sources sharing this surface circuit. No implicit
   * lamp for a self-lit display or underglow; two per stage, not per draw. */
  readonly practicals?: readonly string[];
  /** Fraction of the hot albedo left on cold hardware. Defaults to unity. */
  readonly coldReflectance?: number;
}

/** The child and the carrier each have ONE rigid actuator. Deltas operate
 * in the as-built model basis: parent delta × local delta × stock point. */
export interface GalleryMotionParent {
  readonly part: string;
  readonly parent: string;
  /** True only for an explicitly non-visual joint. The parent is a control
   * output, NOT an extra mesh, selectable part, collider or fracture owner.
   * Every chain must ultimately carry actual visible geometry. */
  readonly frame?: true;
}

/** @param links - Provider-authored rigid hierarchy in the current representation.
 * @param owners - Exact surviving triangle owners (not batch labels).
 * @returns Owners admissible for mechanical outputs only. Virtual parents
 * have no material or hit area, so do not admit them to lights, picking or
 * damage. A frame is admitted only by **being the parent of another output**.
 * Combined with the cycle/depth checks in validateGalleryOverlays, any such
 * chain necessarily ends in visible geometry, even on the coarsest LOD. */
export function galleryMotionOwners(
  links: readonly GalleryMotionParent[] | undefined,
  owners: ReadonlySet<string>,
): ReadonlySet<string> {
  if (links === undefined) return owners;
  if (!Array.isArray(links) || links.length > 4096) throw Error("Invalid motion hierarchy");
  let augmented: Set<string> | undefined;
  for (const link of links as readonly GalleryMotionParent[]) {
    if (typeof link !== "object" || Object.is(link, null)) throw Error("Invalid rigid mount");
    if (link.frame === undefined) {
      // A typo must not implicitly promote a missing visual part into a frame.
      if (!owners.has(link.parent)) throw Error("Missing rigid parent");
    } else {
      if (!Object.is(link.frame, true) || owners.has(link.parent))
        throw Error("Invalid non-visual joint");
      augmented ??= new Set(owners);
      augmented.add(link.parent);
    }
  }
  return augmented ?? owners;
}

/** Test a single material batch, not arbitrary neighbours on the same owner. */
export function emissionRating(
  c: GalleryEmissionControl,
  m: GalleryMesh,
  slot?: string,
): GalleryEmissionRating | undefined {
  if (c.ratings)
    return c.ratings.find(
      (r) =>
        r.material === m.material && (!r.slots || (slot !== undefined && r.slots.includes(slot))),
    );
  if (
    m.emission !== undefined &&
    m.emission > 0 &&
    (!c.materials || c.materials.includes(m.material))
  )
    return { material: m.material, emission: m.emission };
  return undefined;
}

function validRatings(values: readonly GalleryEmissionRating[]): boolean {
  if (!Array.isArray(values) || !values.length || values.length > 32) return false;
  const slots = new Map<string, Set<string>>();
  for (const r of values as readonly GalleryEmissionRating[]) {
    if (
      typeof r !== "object" ||
      Object.is(r, null) ||
      !ids([r.material], 1) ||
      !Number.isFinite(r.emission) ||
      r.emission <= 0 ||
      r.emission > 64 ||
      (r.rgb !== undefined && (!Number.isInteger(r.rgb) || r.rgb < 0 || r.rgb > 0xffffff)) ||
      (r.slots !== undefined && !ids(r.slots, 256))
    )
      return false;
    const seen = slots.get(r.material) ?? new Set<string>();
    if (seen.has("") || (!r.slots && seen.size)) return false;
    for (const key of r.slots ?? [""]) {
      if (seen.has(key)) return false;
      seen.add(key);
    }
    slots.set(r.material, seen);
  }
  return true;
}

/** Bounded text and array validation also rejects sparse arrays. */
function ids(values: readonly string[] | undefined, limit: number): boolean {
  return (
    Array.isArray(values) &&
    values.length > 0 &&
    values.length <= limit &&
    new Set(values).size === values.length &&
    Array.from(values).every((v) => typeof v === "string" && !!v.trim() && v.length <= 512)
  );
}

/** Validate the complete overlay, including addresses already in use by
 * practicals or motion. Every circuit needs real luminous geometry here.
 * Every link must be acyclic, unscaled and resolved at the requested LOD. */
export function validateGalleryOverlays(model: GalleryModel) {
  const controls = model.emissionControls;
  const parents = model.motionParents;
  const bindings = new Map<string, GalleryEmissionControl>();
  if (controls !== undefined) {
    if (!Array.isArray(controls) || controls.length > 128)
      throw Error("Invalid emission inventory");
    const addresses = new Set(
      [...(model.mechanisms?.controls ?? []), ...(model.lightControls ?? [])].map(
        mechanismAddressKey,
      ),
    );
    const fixed = new Set(model.lightControls?.flatMap(galleryLensOwners));
    for (const c of controls as readonly GalleryEmissionControl[]) {
      if (
        !isMechanismAddress(c) ||
        !Object.is(c.kind, "emission") ||
        "outputs" in c ||
        "stops" in c ||
        "pulse" in c ||
        typeof c.label !== "string" ||
        !c.label.trim() ||
        c.label.length > 128 ||
        !isMechanismFraction(c.initial) ||
        !Number.isSafeInteger(c.durationTicks) ||
        c.durationTicks < 1 ||
        c.durationTicks > 600 ||
        (c.coldReflectance !== undefined && !isMechanismFraction(c.coldReflectance)) ||
        (c.ratings !== undefined && (c.materials !== undefined || !validRatings(c.ratings))) ||
        !ids(c.parts, 128) ||
        (c.practicals !== undefined && !ids(c.practicals, 2)) ||
        (c.materials !== undefined && !ids(c.materials, 32)) ||
        addresses.has(mechanismAddressKey(c))
      )
        throw Error("Invalid emission control");
      addresses.add(mechanismAddressKey(c));
      for (const part of c.parts) {
        if (bindings.has(part) || fixed.has(part)) throw Error("Shared emission owner");
        bindings.set(part, c);
      }
    }
    const unlit = new Set(bindings.keys());
    for (const mesh of model.meshes) {
      const visit = (part: string, slot?: string) => {
        const control = bindings.get(part);
        if (!control || !emissionRating(control, mesh, slot)) return;
        if (
          mesh.background ||
          mesh.skin ||
          mesh.unlit ||
          !Number.isFinite(mesh.emission ?? 0) ||
          !mesh.indices.length
        )
          throw Error("Invalid dimmable surface");
        unlit.delete(part);
      };
      if (mesh.surfaces?.length)
        for (const f of mesh.surfaces) visit(f.sourcePart ?? f.part, f.slot);
      else visit(mesh.part);
    }
    if (unlit.size) throw Error("Missing emissive part " + String(unlit.values().next().value));
  }
  if (parents !== undefined) {
    if (!Array.isArray(parents) || parents.length > 4096) throw Error("Invalid motion hierarchy");
    const rigid = new Set<string>(),
      scaled = new Set<string>();
    for (const c of model.mechanisms?.controls ?? [])
      for (const op of c.outputs) (op.kind === "axialScale" ? scaled : rigid).add(op.part);
    const links = new Map<string, string>();
    for (const link of parents as readonly GalleryMotionParent[]) {
      if (
        typeof link !== "object" ||
        Object.is(link, null) ||
        links.has(link.part) ||
        !rigid.has(link.part) ||
        !rigid.has(link.parent) ||
        scaled.has(link.part) ||
        scaled.has(link.parent)
      )
        throw Error("Invalid rigid mount");
      links.set(link.part, link.parent);
    }
    for (const part of links.keys()) {
      let depth = 0;
      for (let id = links.get(part); id !== undefined; id = links.get(id))
        if (++depth > 8) throw Error("Cyclic or too deep rigid mount");
    }
  }
  return bindings;
}
