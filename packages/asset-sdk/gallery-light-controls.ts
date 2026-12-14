import type { GalleryModel, GalleryStage } from "./gallery";
import { isMechanismAddress, mechanismAddressKey, type MechanismAddress } from "./mechanisms";

type Practical = NonNullable<GalleryStage["lights"]>[number];

/** Presentation capability, never part of the signed World mechanism schema.
 * One light owns a bounded practical and a group of explicitly wired emitters. */
export interface GalleryLightControl extends MechanismAddress {
  readonly kind: "light";
  readonly label: string;
  readonly initial: 0 | 1;
  /** Opt into fractional power targets. Ordinary switches retain named stops. */
  readonly continuous?: boolean;
  readonly durationTicks: number;
  readonly light: string;
  /** Primary physical emitter whose location supplies this practical. */
  readonly lens: string;
  /** Other luminous surfaces on this same circuit, never their casing. */
  readonly linkedLenses?: readonly string[];
  /** A visible effect such as a flame ceases to exist when extinguished.
   * Permanent glass and filament hardware must never use this flag. */
  readonly hideWhenOff?: boolean;
  /** Keep a dark fixture dark for consumers of the immutable static stage.
   * Only the retained worker installs its rated light, initially at zero. */
  readonly standby?: Omit<Practical, "id">;
  readonly ratedEmission: number;
}

export const lightStops = [
  { id: "off", label: "Off", value: 0 },
  { id: "on", label: "On", value: 1 },
] as const;

/** A surveyed emitting head. The builder supplies actual optical centres,
 * not object bounds, guessed material names or positions synthesized by UI. */
export interface GalleryPracticalHead
  extends Practical,
    Pick<GalleryLightControl, "linkedLenses" | "hideWhenOff" | "continuous"> {
  readonly id: string;
  readonly lens: string;
  readonly label: string;
  readonly on: boolean;
  readonly emission: number;
}

/** @param heads - Physically ordered heads (along a bar or around a ring).
 * @param circuits - One for a wired filament bundle, two for a paired circuit.
 * @returns At most two real light positions and their exact lens ownership.
 * For a larger fixture take one real middle head per contiguous bank. Do not
 * invent a bright centre between two shades or multiply an emitter rating by
 * the number of surfaces. This bounds both lights and material partitions. */
export function galleryLightRig(heads: readonly GalleryPracticalHead[], circuits: 1 | 2 = 2) {
  if (!heads.length || heads.length > 32) throw Error("Invalid fixture head count");
  if (![1, 2].includes(circuits)) throw Error("Invalid fixture circuit count");
  // Never discard a malformed or duplicated head when reducing the number
  // of practicals. Distinct surveyed owners must still be independently
  // representable in the source manifest, even if switched together.
  const ids = new Set<string>();
  const lenses = new Set<string>();
  for (const head of heads) {
    if (
      !record(head) ||
      !isMechanismAddress({ id: head.id }) ||
      ids.has(head.id) ||
      (head.linkedLenses !== undefined &&
        (!array(head.linkedLenses) || head.linkedLenses.length > 31))
    )
      throw Error("Invalid or duplicate fixture head");
    ids.add(head.id);
    for (const lens of [head.lens, ...(head.linkedLenses ?? [])]) {
      if (lenses.has(lens)) throw Error("Duplicate fixture lens");
      lenses.add(lens);
    }
  }
  const lights: Practical[] = [];
  const lightControls: GalleryLightControl[] = [];
  const count = Math.min(circuits, heads.length);
  for (let i = 0; i < count; i++) {
    const bank = heads.slice(
      Math.floor((i * heads.length) / count),
      Math.floor(((i + 1) * heads.length) / count),
    );
    const pilot = bank[Math.floor((bank.length - 1) / 2)];
    if (
      !pilot ||
      bank.some(
        (head) =>
          head.on !== pilot.on ||
          head.continuous !== pilot.continuous ||
          head.hideWhenOff !== pilot.hideWhenOff ||
          head.color !== pilot.color ||
          head.emission !== pilot.emission ||
          head.range !== pilot.range ||
          head.intensity !== pilot.intensity,
      )
    )
      throw Error("Conflicting fixture head ratings");
    const { id, at, color, range, intensity, on, emission, label, lens } = pilot;
    // A head may have physically connected sub-elements, such as several
    // filaments sharing a base. Do not split them across different banks.
    const linkedLenses = bank.flatMap((head) => [
      ...(head === pilot ? [] : [head.lens]),
      ...(head.linkedLenses ?? []),
    ]);
    if (linkedLenses.length > 31) throw Error("Too many lenses on a practical circuit");
    const rated = { at, color, range, intensity, ...(pilot.beam && { beam: pilot.beam }) };
    if (on) lights.push({ id, ...rated });
    lightControls.push({
      kind: "light",
      id: "power",
      path: [id],
      label: heads.length > count && count > 1 ? "Light circuit " + String(i + 1) : label,
      initial: on ? 1 : 0,
      durationTicks: 9,
      light: id,
      lens,
      ...(linkedLenses.length > 0 && { linkedLenses }),
      ...(pilot.continuous && { continuous: true }),
      ...(pilot.hideWhenOff && { hideWhenOff: true }),
      ...(!on && { standby: rated }),
      ratedEmission: emission,
    });
  }
  return { lights, lightControls };
}

/** @param c - One admitted circuit. @returns Exact semantic owners at this LOD. */
export function galleryLensOwners(c: GalleryLightControl): readonly string[] {
  return [c.lens, ...(c.linkedLenses ?? [])];
}

/** @param model - The original immutable stage with only initially on lights.
 * @returns A retained projection whose two light slots include dormant sources.
 * The player applies the initial zero before its first scene render. Strip the
 * reserve when consumed so rebinding the same projection remains idempotent. */
export function prepareGalleryLightRig(model: GalleryModel): GalleryModel {
  const controls = model.lightControls;
  const stage = model.stage;
  if (controls === undefined) return model;
  if (
    !stage ||
    !array(controls) ||
    controls.length > 2 ||
    !array(stage.lights) ||
    !stage.lights ||
    stage.lights.length > 2
  )
    throw Error("Invalid practical light controls");
  const lights = [...stage.lights];
  const lightControls = controls.map((control) => {
    if (!record(control)) throw Error("Invalid practical light control");
    const { standby, ...rest } = control;
    if (standby === undefined) return control;
    if (!record(standby) || control.initial !== 0 || lights.length >= 2)
      throw Error("Invalid dormant practical");
    const { at, color, range, intensity } = standby;
    lights.push({
      id: control.light,
      at,
      color,
      range,
      intensity,
      ...(standby.beam && { beam: standby.beam }),
    });
    return rest;
  });
  return lights.length === stage.lights.length
    ? model
    : { ...model, stage: { ...stage, lights }, lightControls };
}

/** @param value - Untrusted input, even when the producer is typed.
 * @returns Whether the value is an array without dropping its element types. */
function array(value: unknown): boolean {
  return Array.isArray(value);
}
/** @param value - Candidate entry. @returns Whether field reads are valid. */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Strict worker boundary. Material names and emissive pigments alone never
 * establish a point-light owner. A dimming binding may not simultaneously
 * move the lens until the light has an authored spatial-follow contract. */
export function validateGalleryLightControls(model: GalleryModel, owners: ReadonlySet<string>) {
  // A dimmer may own real lights without using the fixed-lens switch
  // format. Check those sources as strictly as a switched practical.
  const controls = model.lightControls === undefined ? [] : model.lightControls;
  if (
    model.lightControls === undefined &&
    !model.emissionControls?.some((c) => c.practicals !== undefined)
  )
    return;
  const points = model.stage?.lights;
  if (!array(controls) || controls.length > 2 || !points || !array(points) || points.length > 2)
    throw Error("Invalid practical light controls");
  const lights = new Set<string>();
  for (const light of points) {
    if (!record(light)) throw Error("Invalid practical light");
    if (light.id === undefined) continue;
    if (!isMechanismAddress({ id: light.id }) || lights.has(light.id))
      throw Error("Duplicate or invalid practical light ID");
    if (
      !array(light.at) ||
      Number(light.at.length) !== 3 ||
      [0, 1, 2].some((i) => !Number.isFinite(light.at[i]) || Math.abs(Number(light.at[i])) > 1e9) ||
      !Number.isInteger(light.color) ||
      light.color <= 0 ||
      light.color > 0xffffff ||
      !Number.isFinite(light.range) ||
      light.range <= 0 ||
      light.range > 1e6 ||
      !Number.isFinite(light.intensity) ||
      light.intensity <= 0 ||
      light.intensity > 1e6
    )
      throw Error("Invalid rated practical light");
    lights.add(light.id);
  }
  const addresses = new Set(model.mechanisms?.controls.map(mechanismAddressKey));
  const moved = new Set(model.mechanisms?.controls.flatMap((c) => c.outputs.map((v) => v.part)));
  const lenses = new Set<string>();
  const bound = new Set<string>();
  for (const c of controls) {
    if (
      !record(c) ||
      !Object.is(c.kind, "light") ||
      "outputs" in c ||
      "stops" in c ||
      c.standby !== undefined ||
      (c.continuous !== undefined && typeof c.continuous !== "boolean") ||
      (c.hideWhenOff !== undefined && typeof c.hideWhenOff !== "boolean") ||
      !isMechanismAddress(c) ||
      typeof c.label !== "string" ||
      !c.label.trim() ||
      c.label.length > 100 ||
      ![0, 1].includes(c.initial) ||
      !Number.isSafeInteger(c.durationTicks) ||
      c.durationTicks < 1 ||
      c.durationTicks > 600 ||
      !lights.has(c.light) ||
      (c.linkedLenses !== undefined && (!array(c.linkedLenses) || c.linkedLenses.length > 31)) ||
      !Number.isFinite(c.ratedEmission) ||
      c.ratedEmission <= 0 ||
      c.ratedEmission > 8 ||
      bound.has(c.light) ||
      addresses.has(mechanismAddressKey(c))
    )
      throw Error("Unbound practical light control");
    for (const lens of galleryLensOwners(c)) {
      if (
        typeof lens !== "string" ||
        !lens.trim() ||
        lens.length > 512 ||
        !owners.has(lens) ||
        moved.has(lens) ||
        lenses.has(lens)
      )
        throw Error("Invalid or shared practical lens");
      lenses.add(lens);
    }
    bound.add(c.light);
    addresses.add(mechanismAddressKey(c));
  }
  for (const c of model.emissionControls ?? []) {
    if (c.practicals === undefined) continue;
    // Unlit chrome may share an owner with the lens, but no transform
    // may drag any head out from underneath its fixed light source.
    if (
      !array(c.practicals) ||
      c.practicals.length < 1 ||
      c.practicals.length > 2 ||
      !array(c.parts) ||
      c.parts.some((part) => moved.has(part))
    )
      throw Error("Invalid practical dimmer");
    for (const id of c.practicals) {
      if (!lights.has(id) || bound.has(id)) throw Error("Unbound or shared practical dimmer");
      bound.add(id);
    }
  }
}
