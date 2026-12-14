import { hashAssetRecipe, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  BuildRequest,
  BuiltAsset,
  ColliderRecipe,
  LocalPose,
  PreparedAsset,
  Provider,
  ProviderBudget,
  ProviderControl,
  ProviderInput,
  ProviderResult,
  SupportPort,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { ContractFault, deriveSeedDigest, parseLocalId } from "@scenurgy/contracts";
import { body } from "./body";
import { serviceBays } from "./service-bays";
import type { ServiceSettings } from "./service-settings";
import { cabin } from "./cabin";
import type { CabinDetail } from "./cabin-interior";
import { fascia } from "./fascia";
import { wheels } from "./wheels";
import { Car, Pen, slot } from "./mesh";
import type { V } from "./mesh";
import { finishID, substance, transmission } from "./materials";
import { defaults, design, key, operation, parameters } from "./parameters";
import type { CarParameters } from "./parameters";

const type = key("Car");
// Each face owns its corners, with at most three per triangle. In the worst
// case one needs six Float32 values per corner plus a Uint32 index, i.e.
// 3 × (6 × 4 + 4) = 84 bytes. Shared quad corners and 16-bit indices save
// space in practice. The distance estimates include omitted fittings, with
// room for coarse mirror housings and simplified trim measured in metres.
const limits = [
  { maxTriangles: 50000, deviation: 0 },
  { maxTriangles: 22000, deviation: 0.085 },
  { maxTriangles: 9000, deviation: 0.21 },
].map((entry) => ({ ...entry, maxBytes: 84 * entry.maxTriangles }));

/** @param id - Local declaration path. @returns Its checked recipe identity. */
const local = (id: string) => parseLocalId(id, "/automobiles/id");
/** @param at - Absolute child datum. @param parent - Absolute owner datum.
 * @returns Translation in owner coordinates. Fabrication uses parallel axes
 * for every component, so the inverse parent rotation is the identity. */
function relative(at: V, parent: V): LocalPose {
  return {
    position: [at[0] - parent[0], at[1] - parent[1], at[2] - parent[2]],
    rotation: [0, 0, 0, 1],
  };
}

/** @param p - Complete assignment. @param variation - Stable registration draw.
 * @returns The common fabrication plan. Creating part declarations allocates
 * neither vertices nor triangles. Only Pen.render invokes their closures. */
/** Unpublished fabrication variant used only by the ephemeral Models preview. */
export interface AutomobilePreview {
  readonly service: ServiceSettings;
  readonly cabin?: CabinDetail;
}

export function assembly(p: CarParameters, variation: number, preview?: AutomobilePreview): Car {
  const car = new Car(p, variation, preview !== undefined);
  body(car, preview?.service);
  cabin(car, preview?.cabin, preview !== undefined);
  fascia(car);
  wheels(car);
  if (preview) serviceBays(car, preview.service);
  return car;
}

/** @param car - Complete fabrication plan with all optional equipment resolved.
 * @returns One conservative, independent kinematic proxy. Boxes approximate
 * the primary body and glazed volume. Tyre spheres preserve wheel radius and
 * the actual road tangent. They overestimate tyre width away from the tangent,
 * so optical queries always use the separately labelled render surfaces.
 */
function contacts(car: Car): Pick<AssetConstruction, "colliders" | "supports"> {
  const { p, d } = car;
  const colliders: ColliderRecipe[] = [];
  const supports: SupportPort[] = [];
  for (const part of car.parts) {
    const id = local(part.id);
    if (part.id === "body") {
      colliders.push({
        id: local("chassis"),
        part: id,
        response: "solid",
        pose: relative([0, (d.floor + d.belt) / 2, 0], part.at),
        shape: { kind: "box", size: [p.width, d.belt - d.floor, p.length] },
      });
    } else if (part.id === "cabin") {
      // Use the glass feet (the wider of the two spans) for a conservative
      // front/rear enclosure independent of windshield and rear-window rake.
      colliders.push({
        id: local("glasshouse"),
        part: id,
        response: "solid",
        pose: relative([0, (d.belt + p.height) / 2, (d.rearBase + d.frontBase) / 2], part.at),
        shape: {
          kind: "box",
          size: [2 * d.glassWidth, p.height - d.belt, d.frontBase - d.rearBase],
        },
      });
    } else if (part.type === "Tyre") {
      const [x, , z] = part.at;
      colliders.push({
        id: local(part.id + ".sphere"),
        part: id,
        response: "solid",
        pose: relative([x, d.r, z], part.at),
        shape: { kind: "sphere", radius: d.r },
      });
      // A nominal 40 kN placement allowance is divided equally among the
      // four contacts, not a simulated axle load. At a tyre origin y=r,
      // its road port is exactly (0,-r,0). One millimetre of seating tolerance
      // covers world transform round-off while still detecting a lifted wheel.
      supports.push({
        id: local(part.id + ".contact"),
        part: id,
        contract: key("roadContact"),
        version: 1,
        pose: relative([x, 0, z], part.at),
        required: true,
        tolerance: 0.001,
        mode: "requiresSupport",
        loadNewtons: 10000,
      });
    }
  }
  return { colliders, supports };
}

/** @param car - Plan shared with the mesh writer.
 * @returns The complete geometry-independent semantic and mechanical recipe.
 * Dotted names encode ancestry at declaration time. Group nodes (last = −1)
 * retain their poses without claiming any triangles. Slot names use the same
 * formatter as the range writer, including multiple materials on one part. */
export function construction(car: Car): AssetConstruction {
  const { p, d } = car;
  const datums = new Map(car.parts.map(({ id, at }) => [id, at]));
  const parts: AssetPart[] = [];
  const slots: SurfaceSlot[] = [];
  const { colliders, supports } = contacts(car);
  for (const part of car.parts) {
    const id = local(part.id);
    const dot = part.id.lastIndexOf(".");
    const parent = part.id === "body" ? undefined : dot < 0 ? "body" : part.id.slice(0, dot);
    const datum: V | undefined = parent === undefined ? [0, 0, 0] : datums.get(parent);
    if (!datum)
      throw new ContractFault("InvalidAsset", "/automobiles/parts", "Missing component parent");
    parts.push({
      id,
      type: key(part.type),
      pose: relative(part.at, datum),
      ...(parent === undefined ? {} : { parent: local(parent) }),
    });
    for (const paint of new Set(part.paints)) {
      slots.push({
        id: slot(part.id, paint),
        part: id,
        substance: key(substance[paint]),
        appearance: finishID(paint),
        optical:
          paint === "glass"
            ? { kind: "transmissive", transmittance: transmission(p) }
            : { kind: "opaque" },
      });
    }
  }
  // The drawing admits mirror pods outboard, a roof box above the rack and
  // projecting splitter or guard hardware. Reserve their worst-case spans
  // regardless of active LOD. Tyres establish the common ground plane y=0.
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: {
      min: [-d.half - 0.33, 0, d.tail - 0.24],
      max: [d.half + 0.33, p.height + 0.5, d.nose + 0.24],
    },
    parts,
    slots,
    colliders,
    supports,
    attachments: [],
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: key("rigidBodywork") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      exactParts: car.parts.filter((part) => part.last >= level).map((part) => local(part.id)),
      ports: supports.map((port) => port.id),
    })),
  };
}

/** The serial and complete design pin persist across render jobs. A recipe
 * carries plain data only, including the independently checkable construction. */
export interface AutomobileRecipe extends PreparedAsset {
  /** Every part-affecting control is mandatory after the first admission. */
  readonly parameters: CarParameters & { readonly design: typeof design };
  /** Unsigned 32-bit cosmetic draw, never an identifier or a placement key. */
  readonly variation: number;
}

/** @param record - Detached preparation at the worker or recovery boundary.
 * @returns Exact v1 controls, rejecting omitted assignments even if today's
 * defaults happen to match them. Reject future or foreign designs explicitly. */
export function decodeAutomobileRecipe(record: PreparedAsset): AutomobileRecipe {
  if (
    record.provider !== operation ||
    record.outputType !== type ||
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    !("design" in record.parameters) ||
    record.parameters.design !== design ||
    Object.keys(record.parameters).length !== Object.keys(defaults).length + 1 ||
    !("variation" in record) ||
    typeof record.variation !== "number" ||
    !Number.isSafeInteger(record.variation) ||
    record.variation < 0 ||
    record.variation > 0xffffffff
  )
    throw new ContractFault(
      "InvalidAsset",
      "/automobiles/recipe",
      "Incomplete or incompatible road car recipe",
    );
  const p = parameters(record.parameters);
  return { ...record, parameters: { ...p, design }, variation: record.variation };
}

/** @param budget - Host lease. @param level - Requested level.
 * @returns Whether size and emission passes over all four assemblies fit.
 * Independent semantic part counts do not multiply fabrication passes. */
function fits(budget: ProviderBudget, level: number): boolean {
  const limit = limits[level];
  return (
    limit !== undefined &&
    budget.work >= 8 &&
    budget.bytes >= limit.maxBytes &&
    budget.triangles >= limit.maxTriangles
  );
}

/** @param expected - Fresh descriptor made by this exact provider edition.
 * @param stored - Corresponding node of the SDK-checked construction.
 * @returns Exact agreement independently of JSON object key order. The
 * bounded depth of the generated tree limits recursion. Arrays are ordered
 * and the same own keys are required, including every slot and contact pose.
 * Comparing the plain nodes directly avoids canonicalising two extra copies
 * of the entire part table on every LOD switch. The full recipe hash below
 * remains mandatory, including all provider and host metadata. */
function matches(expected: unknown, stored: unknown): boolean {
  if (expected === stored) return true;
  if (
    !expected ||
    !stored ||
    typeof expected !== "object" ||
    typeof stored !== "object" ||
    Array.isArray(expected) !== Array.isArray(stored)
  )
    return false;
  const keys = Object.keys(expected);
  if (keys.length !== Object.keys(stored).length) return false;
  for (const field of keys) {
    if (
      !Object.hasOwn(stored, field) ||
      !matches(Reflect.get(expected, field), Reflect.get(stored, field))
    )
      return false;
  }
  return true;
}

/** One stateless object provider. A fresh plan and its render buffers belong
 * to exactly one invocation. There are no renderer, ECS or queue dependencies. */
export class AutomobileBuilder implements Provider<CarParameters, AutomobileRecipe, BuiltAsset> {
  /** @param packageDigest - Manifest digest approved by the installation.
   * @param preview - Ephemeral Models assignment, never used by a World link. */
  constructor(
    private readonly packageDigest: string,
    private readonly preview?: AutomobilePreview,
  ) {}

  /** @param input - Admitted controls and ownership fence.
   * @param control - Cooperative job cancellation.
   * @returns Sealed construction or an explicit budget/unsupported outcome. */
  async prepare(
    input: ProviderInput<CarParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<AutomobileRecipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== type)
      return { kind: "Unknown", reason: "Unsupported" };
    if (!fits(input.budget, 0)) return { kind: "Unknown", reason: "BudgetExceeded" };
    const p = parameters(input.params);
    // A World seed can be a 128-bit decimal string. Hash the full address
    // before reading eight hex digits to avoid aliasing through IEEE-754.
    const hash = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: operation + "@1",
      purpose: "registrationPlate",
      candidate: "serial",
    });
    control.signal.throwIfAborted();
    const variation = Number.parseInt(hash.slice(0, 8), 16);
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: type,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters: { ...p, design },
      variation,
      construction: construction(assembly(p, variation, this.preview)),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /** @param input - A sealed record and one requested geometry level.
   * @param control - Cooperative cancellation, also checked per part by Pen.
   * @returns Transferable buffers for that one level. Neither a changed digest
   * nor a re-sealed inconsistent part hierarchy may reach the mesh writer. */
  async build(
    input: BuildRequest<AutomobileRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = input;
    if (!Number.isInteger(level) || !limits[level])
      return { kind: "Unknown", reason: "Unsupported" };
    if (!fits(budget, level)) return { kind: "Unknown", reason: "BudgetExceeded" };
    const prepared = decodeAutomobileRecipe(validatePreparedAsset(input.prepared));
    const { digest, ...record } = prepared;
    const car = assembly(record.parameters, record.variation, this.preview);
    if (
      record.packageDigest !== this.packageDigest ||
      !matches(construction(car), record.construction) ||
      (await hashAssetRecipe(record)) !== digest
    )
      throw new ContractFault(
        "InvalidAsset",
        "/automobiles/recipe",
        "Recipe disagrees with pinned construction",
      );
    control.signal.throwIfAborted();
    const geometry = new Pen(level, input.geometryQuality).render(car.parts, control.signal);
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
  }
}
