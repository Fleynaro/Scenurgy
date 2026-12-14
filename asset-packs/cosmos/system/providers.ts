import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { decodeStrictJson, defaultInputLimits } from "@scenurgy/contracts";
import { cosmosHash } from "../geometry";
import type { PlannedBody } from "./placement";
import type { SpaceAppearance, SpaceSystemRequest } from "./request";

/** Admission for both presets and patches; callers cannot submit a partial recipe. */
export function validateControls(
  fields: readonly GalleryField[],
  values: GalleryValues,
  owner: string,
): void {
  const declared = new Set(fields.map((field) => field.key));
  for (const key of Object.keys(values)) {
    if (!declared.has(key)) throw new TypeError(owner + ": unknown control " + key);
  }
  for (const field of fields) {
    const v = values[field.key];
    if (Object.hasOwn(values, field.key)) {
      if (field.kind === "toggle" && typeof v === "boolean") continue;
      if (field.kind === "select" && field.options.some((o) => v === o.value)) continue;
      if (
        field.kind === "range" &&
        typeof v === "number" &&
        Number.isFinite(v) &&
        v >= field.min &&
        v <= field.max &&
        field.step > 0
      ) {
        const steps = (v - field.min) / field.step;
        // Match Gallery admission even when a decimal step is not exactly binary.
        if (Math.abs(steps - Math.round(steps)) <= 1e-5) continue;
      }
      if (field.kind === "json" && typeof v === "string") {
        decodeStrictJson(v, { ...defaultInputLimits, maxBytes: field.maxBytes });
        continue;
      }
    }
    throw new RangeError(owner + ": invalid or missing control " + field.key);
  }
}

function addressedSeed(seed: number, id: string, field: GalleryField & { kind: "range" }): number {
  // A named substream is unaffected by inserting, deleting or moving other bodies.
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  const count = 1 + Math.floor((field.max - field.min) / field.step);
  return field.min + Math.floor(cosmosHash(seed, hash) * count) * field.step;
}

export interface Job {
  readonly builder: GalleryBuilder;
  readonly values: GalleryValues;
  readonly planned?: PlannedBody;
}

export function indexProviders(
  sources: readonly GalleryBuilder[],
): ReadonlyMap<string, GalleryBuilder> {
  const catalog = new Map<string, GalleryBuilder>();
  for (const builder of sources) {
    if (builder.id === "space-system" || catalog.has(builder.id))
      throw new TypeError("Recursive or duplicate space provider: " + builder.id);
    catalog.set(builder.id, builder);
  }
  return catalog;
}

type Level = NonNullable<SpaceSystemRequest["lod"]>;

/** Resolve finite inspection slots before *any* geometry. Projected radius is an
 * orthographic importance estimate; the viewer may explicitly weight a tiny moon
 * higher than a nearby giant. ID-sorted input gives stable ties, not array order.
 * Explicit levels reserve a slot first or fail; never silently lower a director pin. */
function allocate(
  catalog: ReadonlyMap<string, GalleryBuilder>,
  plan: readonly PlannedBody[],
  ceiling: Level,
): ReadonlyMap<string, Level> {
  let near = ceiling === "near" ? 1 : 0;
  let mid = ceiling === "near" ? 8 : ceiling === "mid" ? 4 : 0;
  const levels = new Map<string, Level>();
  const flexible: { id: string; weight: number }[] = [];
  for (const { body, placement } of plan) {
    if (!catalog.get(body.builder)?.fields.some((f) => f.key === "lod")) continue;
    const pin = body.values?.lod;
    if (pin === undefined) {
      flexible.push({ id: body.id, weight: placement.displayRadius * (body.detailWeight ?? 1) });
      continue;
    }
    if (pin !== "near" && pin !== "mid" && pin !== "far")
      throw new RangeError(body.id + ": invalid lod");
    if ((pin === "near" && --near < 0) || (pin === "mid" && --mid < 0))
      throw new RangeError(body.id + ": explicit lod exceeds the shared detail ceiling");
    levels.set(body.id, pin);
  }
  flexible.sort((a, b) => b.weight - a.weight);
  for (const { id: owner } of flexible) {
    if (near > 0) {
      levels.set(owner, "near");
      near--;
    } else if (mid > 0) {
      levels.set(owner, "mid");
      mid--;
    } else levels.set(owner, "far");
  }
  return levels;
}

/** Resolve *every* declared dependency and validate patches before constructing the first mesh. */
export function prepare(
  sources: readonly GalleryBuilder[],
  request: SpaceSystemRequest,
  plan: readonly PlannedBody[],
): readonly Job[] {
  const catalog = indexProviders(sources);
  const ceiling = request.lod ?? "mid";
  const levels = allocate(catalog, plan, ceiling);
  function admit(key: string, look: SpaceAppearance, planned?: PlannedBody): Job {
    const id = planned?.body.id ?? "backdrop";
    const builder = catalog.get(key);
    if (!builder || (planned && key === "star-sky"))
      throw new TypeError(id + ": invalid space provider " + key);
    const preset = builder.presets[look.preset ?? 0];
    if (!preset) throw new RangeError(id + ": unknown preset for " + key);
    const values = { ...preset.values, ...look.values };
    for (const field of builder.fields) {
      const explicit = Object.hasOwn(look.values ?? {}, field.key);
      if (field.key === "lod") {
        if (planned) values.lod = levels.get(id) ?? ceiling;
        else if (!explicit) values.lod = ceiling === "far" ? "far" : "mid";
        else if (values.lod === "near" || (ceiling === "far" && values.lod === "mid"))
          throw new RangeError("Sky lod exceeds the shared detail ceiling");
      }
      if (field.key === "seed" && !explicit && field.kind === "range" && request.seed !== undefined)
        values.seed = addressedSeed(request.seed, id, field);
      if (planned && field.key === "radiusM") {
        if (explicit && values.radiusM !== planned.body.radiusM)
          throw new RangeError(id + ": conflicting radiusM");
        values.radiusM = planned.body.radiusM;
      }
    }
    validateControls(builder.fields, values, id);
    return { builder, values, ...(planned ? { planned } : {}) };
  }
  const jobs = plan.map((entry) => admit(entry.body.builder, entry.body, entry));
  // Even a hidden backdrop may be saved and enabled later; reject stale patches now.
  if (request.starfield || request.sky) {
    const sky = admit("star-sky", request.sky ?? {});
    if (request.starfield !== false) jobs.push(sky);
  }
  return jobs;
}
