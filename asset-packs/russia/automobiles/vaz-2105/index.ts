import { engineFittingTypes } from "./engine-fittings";
import {
  linkAssetProvider,
  sealAssetRecipe,
  hashAssetRecipe,
  validatePreparedAsset,
  type AssetConstruction,
  type Provider,
  type ProviderInput,
  type ProviderControl,
  type PreparedAsset,
  type BuiltAsset,
  type BuildRequest,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import {
  ContractFault,
  parseSymbol,
  deriveSeedDigest,
  type SymbolDefinition,
  type PackPin,
} from "@scenurgy/contracts";
import {
  automobilesManifest,
  interiorTypes,
  serviceTypes,
  construction,
  Pen,
  type Car,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { decodeVaz2105, vazFields, type VazParameters } from "./parameters";
import { assemble } from "./assembly";
export { decodeVaz2105, vazFields, type VazParameters };

/** The installed edition owns every symbol; drawing roles and surface paths
 * are unchanged. This avoids a dependency on the legacy World automotive pin. */
const key = (id: string) => parseSymbol("russia:" + id, "/russia/automobiles");
const operation = key("vaz2105"),
  type = key("Vaz2105");
/** @param id - Shared coachwork symbol. @returns The same stock in this catalog. */
export const localSymbol = (id: string) => key("vehicle." + id.slice(id.indexOf(":") + 1));
export const vazSymbols: readonly SymbolDefinition[] = [
  { id: operation, kind: "provider", label: "VAZ-2105 builder", outputs: [type] },
  { id: type, kind: "type", label: "VAZ-2105" },
  { id: localSymbol("batteryCase"), kind: "value", label: "Battery case" },
  { id: localSymbol("cargoFelt"), kind: "value", label: "Graphite needle felt" },
  { id: localSymbol("seatThread"), kind: "value", label: "Upholstery thread" },
  { id: localSymbol("walnut"), kind: "value", label: "Satin walnut veneer" },
  ...automobilesManifest.symbols.flatMap((s): SymbolDefinition[] =>
    s.kind === "type" || s.kind === "value"
      ? [{ id: localSymbol(s.id), kind: s.kind, label: s.label }]
      : [],
  ),
  ...[
    ...interiorTypes,
    ...serviceTypes,
    ...engineFittingTypes,
    "AirCleaner",
    "FuelTank",
    "SpareWheel",
    "WindowCrank",
    "ParkingBrake",
    "MudFlap",
    "FuelDoor",
    "GearBoot",
    "Distributor",
    "ToolRoll",
    "DashboardSwitch",
    "QuarterVent",
    "SeatPleats",
    "SunVisor",
  ].map((label): SymbolDefinition => ({ id: localSymbol(label), kind: "type", label })),
];

/** @param car - Dry plan without geometry. @returns All measured datums
 * in +Z metres. Allow four-point steering wheel and engine hardware
 * to exceed generic car inspection tiers; still cap every LOD separately. */
function survey(car: Car): AssetConstruction {
  const stock = construction(car);
  return {
    ...stock,
    parts: stock.parts.map((p) => ({ ...p, type: localSymbol(p.type) })),
    slots: stock.slots.map((s) => ({
      ...s,
      substance: localSymbol(s.id === "engineBay.battery.carbon" ? "Polymer" : s.substance),
      appearance: localSymbol(
        s.id === "engineBay.battery.carbon"
          ? "batteryCase"
          : /^(?:cargoWell(?:\.(?:leftArch|rightArch|floor))?|boot\.carpet)\.seat$/u.test(s.id)
            ? "cargoFelt"
            : s.id.endsWith(".checks.seat")
              ? "seatThread"
              : s.id.endsWith(".veneer.dash")
                ? "walnut"
                : s.appearance,
      ),
    })),
    supports: stock.supports.map((s) => ({ ...s, contract: localSymbol(s.contract) })),
    fracture: { kind: "none", reason: localSymbol("rigidBodywork") },
    lods: stock.lods.map((l) => {
      const maxTriangles = l.level === 0 ? 89000 : l.level === 1 ? 30000 : 12000;
      return { ...l, maxTriangles, maxBytes: 84 * maxTriangles };
    }),
  };
}
interface Recipe extends PreparedAsset {
  readonly parameters: VazParameters;
  readonly variation: number;
}
const busy = { kind: "Unknown", reason: "BudgetExceeded" } as const;

/** Stateless registered builder. The same plan runs during preparation and
 * on the selected representation only; the sealed recipe never captures functions. */
export class Vaz2105Builder implements Provider<VazParameters, Recipe, BuiltAsset> {
  constructor(private readonly digest: string) {}
  /** @param input - Checked saloon equipment. @param control - Worker cancellation.
   * @returns Semantics, four contact ports and optical stock before tessellation. */
  async prepare(
    input: ProviderInput<VazParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<Recipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== type)
      return { kind: "Unknown", reason: "Unsupported" };
    if (input.budget.work < 4) return busy;
    const parameters = decodeVaz2105(input.params);
    const digest = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: operation + "@1",
      purpose: "registrationPlate",
      candidate: "serial",
    });
    const variation = Number.parseInt(digest.slice(0, 8), 16);
    const construction = survey(assemble(parameters, variation));
    const { min, max } = construction.bounds;
    if (
      min.some((v, i) => v < (input.scope.min[i] ?? 0)) ||
      max.some((v, i) => v > (input.scope.max[i] ?? 0))
    )
      return {
        kind: "RejectedAssignment",
        assignment: input.feature,
        reason: "Saloon exceeds vehicle bay",
      };
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: type,
      recipeVersion: 1,
      parameters,
      variation,
      construction,
      packageDigest: this.digest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }
  /** @param input - Restored assignment, LOD and geometry tier.
   * @param control - Cancellation tested at part granularity.
   * @returns The selected mesh only after the same schedule reproduces the seal. */
  async build(
    input: BuildRequest<Recipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { prepared, level, budget } = input;
    const { digest, ...record } = prepared;
    if (record.packageDigest !== this.digest) throw RangeError("Wrong VAZ provider edition");
    const car = assemble(record.parameters, record.variation);
    const stock = survey(car);
    const cap = stock.lods[level];
    if (!Number.isInteger(level) || !cap) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 8 || budget.bytes < cap.maxBytes || budget.triangles < cap.maxTriangles)
      return busy;
    if ((await hashAssetRecipe({ ...record, construction: stock })) !== digest)
      throw RangeError("Inconsistent VAZ construction");
    const geometry = new Pen(level, input.geometryQuality).render(car.parts, control.signal);
    return { kind: "Witness", value: { schemaVersion: 1, level, recipe: digest, geometry } };
  }
}

/** @param pin - Catalog verified by the host. @returns A strict codec and a fresh provider per invocation. */
export function linkVaz2105(pin: PackPin) {
  if (pin.namespace !== "russia" || pin.version !== "1.0.0")
    throw RangeError("Unknown Russia car edition");
  return linkAssetProvider<VazParameters, Recipe, BuiltAsset, never>({
    pin,
    id: operation,
    params: decodeVaz2105,
    create: () => new Vaz2105Builder(pin.digest),
    prepared(raw) {
      const r = validatePreparedAsset(raw);
      if (
        r.provider !== operation ||
        r.outputType !== type ||
        r.recipeVersion !== 1 ||
        !("parameters" in r) ||
        !r.parameters ||
        typeof r.parameters !== "object" ||
        Object.keys(r.parameters).length !== vazFields.length ||
        !("variation" in r) ||
        typeof r.variation !== "number" ||
        !Number.isInteger(r.variation) ||
        r.variation < 0 ||
        r.variation > 0xffffffff
      )
        throw new ContractFault("InvalidAsset", "/russia/vaz2105", "Incomplete vehicle recipe");
      return { ...r, parameters: decodeVaz2105(r.parameters), variation: r.variation };
    },
  });
}
