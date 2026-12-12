import type { GalleryValues } from "@scenurgy/asset-sdk";
import { canonicalJson, decodeStrictJson } from "@scenurgy/contracts";
import type { CosmosVec3 } from "../geometry";

/** An instantaneous elliptic state, not a simulated trajectory. Angles are degrees. */
export interface SpaceOrbit {
  readonly semiMajorAxisM: number;
  readonly meanAnomalyDeg: number;
  readonly eccentricity?: number;
  readonly inclinationDeg?: number;
  readonly ascendingNodeDeg?: number;
  readonly periapsisDeg?: number;
  readonly centralMassKg?: number;
}

/** Preset number is zero-based. A partial patch never bypasses the child's field domains. */
export interface SpaceAppearance {
  readonly preset?: number;
  readonly values?: GalleryValues;
}

/** Object origins either have a fixed offset or follow an ellipse, never both. */
export type SpaceBody = SpaceAppearance & {
  readonly id: string;
  readonly builder: string;
  readonly radiusM: number;
  readonly parent?: string;
  /** Multiplier of projected radius for the shared detail budget, not a physical scale. */
  readonly detailWeight?: number;
  readonly rotationDeg?: CosmosVec3;
} & (
    | { readonly atM: CosmosVec3; readonly orbit?: never }
    | { readonly orbit: SpaceOrbit; readonly atM?: never }
  );

/** Only the overview uses these four artistic controls. SI facts remain untouched. */
export interface SpaceAtlas {
  readonly distancePower: number;
  readonly sizePower: number;
  readonly referenceRadiusM: number;
  readonly referenceSize: number;
}

export interface SpaceLayout {
  readonly bodies: readonly SpaceBody[];
  readonly metresPerUnit: number;
  readonly originM?: CosmosVec3;
  readonly atlas?: SpaceAtlas;
  readonly seed?: number;
  /** Omit to allow intersecting envelopes, e.g. for superimposed gas clouds. */
  readonly minimumGapM?: number;
  /** Optional independent appearance for the single camera-relative star shell. */
  readonly sky?: SpaceAppearance;
}

export interface SpaceSystemRequest extends SpaceLayout {
  readonly projection?: "physical" | "atlas";
  readonly lod?: "near" | "mid" | "far";
  readonly showOrbits?: boolean;
  readonly starfield?: boolean;
}

export const layoutLimits = {
  maxBytes: 32_768,
  maxArrayItems: 64,
  maxDepth: 8,
  maxNodes: 4_096,
  maxObjectFields: 256,
} as const;

type Data = Readonly<Record<string, unknown>>;
function record(x: unknown, path: string, keys?: readonly string[]): asserts x is Data {
  if (typeof x !== "object" || x === null || Array.isArray(x))
    throw new TypeError(path + ": expected object");
  if (keys)
    for (const name of Object.keys(x))
      if (!keys.includes(name)) throw new TypeError(path + ": unknown field " + name);
}

function scalar(x: unknown, path: string, min: number, max: number, integer = false): void {
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    x < min ||
    x > max ||
    (integer && !Number.isSafeInteger(x))
  )
    throw new RangeError(path + ": value out of range");
}

function vector(x: unknown, path: string, limit: number): void {
  if (!Array.isArray(x) || x.length !== 3) throw new TypeError(path + ": expected XYZ tuple");
  for (const component of x) scalar(component, path, -limit, limit);
}

function id(x: unknown, path: string): asserts x is string {
  // A dot separates the owning body from the child's local surface slot.
  if (typeof x !== "string" || !/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/u.test(x))
    throw new TypeError(path + ": expected a stable local identifier");
}

function appearance(x: Data, path: string): void {
  if ("preset" in x) scalar(x.preset, path + ".preset", 0, 65_535, true);
  if ("values" in x) {
    record(x.values, path + ".values");
    for (const [name, value] of Object.entries(x.values)) {
      if (typeof value !== "number" && typeof value !== "boolean" && typeof value !== "string")
        throw new TypeError(path + ".values." + name + ": expected a child control");
    }
  }
}

function validateLayout(x: Data): void {
  scalar(x.metresPerUnit, "metresPerUnit", 1e-9, 1e30);
  if ("originM" in x) vector(x.originM, "originM", 1e30);
  if ("seed" in x) scalar(x.seed, "seed", 0, 0xffff_ffff, true);
  if ("minimumGapM" in x) scalar(x.minimumGapM, "minimumGapM", 0, 1e30);
  if ("sky" in x) {
    record(x.sky, "sky", ["preset", "values"]);
    appearance(x.sky, "sky");
  }
  if ("atlas" in x) {
    record(x.atlas, "atlas", ["distancePower", "sizePower", "referenceRadiusM", "referenceSize"]);
    scalar(x.atlas.distancePower, "atlas.distancePower", 0.05, 1);
    scalar(x.atlas.sizePower, "atlas.sizePower", 0, 1);
    scalar(x.atlas.referenceRadiusM, "atlas.referenceRadiusM", 1e-9, 1e30);
    scalar(x.atlas.referenceSize, "atlas.referenceSize", 1e-9, 1e9);
  }
  if (!Array.isArray(x.bodies) || !x.bodies.length || x.bodies.length > layoutLimits.maxArrayItems)
    throw new RangeError("bodies: expected 1 to 64 objects");

  const identifiers = new Set<string>();
  for (const [n, raw] of x.bodies.entries()) {
    const b: unknown = raw;
    const path = "bodies[" + String(n) + "]";
    record(b, path, [
      "id",
      "builder",
      "preset",
      "values",
      "radiusM",
      "parent",
      "detailWeight",
      "rotationDeg",
      "atM",
      "orbit",
    ]);
    id(b.id, path + ".id");
    id(b.builder, path + ".builder");
    if (identifiers.has(b.id) || b.id === "backdrop")
      throw new TypeError("Duplicate or reserved id: " + b.id);
    identifiers.add(b.id);
    if ("detailWeight" in b) scalar(b.detailWeight, path + ".detailWeight", 0, 1000);
    if ("parent" in b) id(b.parent, path + ".parent");
    if ("rotationDeg" in b) vector(b.rotationDeg, path + ".rotationDeg", 360_000);
    scalar(b.radiusM, path + ".radiusM", 1e-9, 1e30);
    appearance(b, path);
    if ("orbit" in b === "atM" in b)
      throw new TypeError(path + ": specify exactly one of atM and orbit");
    if ("atM" in b) vector(b.atM, path + ".atM", 1e30);
    else {
      const o = b.orbit;
      record(o, path + ".orbit", [
        "semiMajorAxisM",
        "eccentricity",
        "meanAnomalyDeg",
        "inclinationDeg",
        "ascendingNodeDeg",
        "periapsisDeg",
        "centralMassKg",
      ]);
      scalar(o.semiMajorAxisM, path + ".orbit.semiMajorAxisM", 1, 1e18);
      scalar(o.meanAnomalyDeg, path + ".orbit.meanAnomalyDeg", -360_000, 360_000);
      if ("centralMassKg" in o) scalar(o.centralMassKg, path + ".orbit.centralMassKg", 1e10, 1e42);
      if ("eccentricity" in o) scalar(o.eccentricity, path + ".orbit.eccentricity", 0, 0.999999);
      for (const key of ["inclinationDeg", "ascendingNodeDeg", "periapsisDeg"])
        if (key in o) scalar(o[key], path + ".orbit." + key, -360_000, 360_000);
    }
  }
}

const layoutKeys = ["bodies", "metresPerUnit", "originM", "seed", "minimumGapM", "sky", "atlas"];
function validate(x: unknown, gallery: boolean): asserts x is SpaceSystemRequest {
  record(
    x,
    "layout",
    gallery ? layoutKeys : [...layoutKeys, "projection", "lod", "starfield", "showOrbits"],
  );
  validateLayout(x);
  if ("projection" in x && x.projection !== "atlas" && x.projection !== "physical")
    throw new TypeError("Invalid projection");
  if ("lod" in x && x.lod !== "near" && x.lod !== "mid" && x.lod !== "far")
    throw new TypeError("Invalid lod");
  for (const flag of ["starfield", "showOrbits"])
    if (flag in x && typeof x[flag] !== "boolean") throw new TypeError("Invalid " + flag);
}

/** Decode Gallery text without accepting duplicate keys stripped by JSON.parse. */
export function decodeSpaceLayout(text: string): SpaceLayout {
  const layout = decodeStrictJson(text, layoutLimits);
  validate(layout, true);
  return layout;
}

/** Snapshot before awaiting providers, rejecting accessors, cycles and non-finite data. */
export function snapshotRequest(request: SpaceSystemRequest): SpaceSystemRequest {
  // Programmatic callers can fill all four switches in addition to a full Gallery layout.
  const snapshot: unknown = JSON.parse(
    canonicalJson(request, {
      ...layoutLimits,
      maxBytes: layoutLimits.maxBytes + 128,
      maxNodes: layoutLimits.maxNodes + 4,
    }),
  );
  validate(snapshot, false);
  return snapshot;
}
