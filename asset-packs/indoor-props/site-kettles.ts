import {
  decodePlacedFloorRead,
  hashAssetRecipe,
  linkAssetProvider,
  placedFloorSupportQuery,
  sealAssetRecipe,
  type BuiltAsset,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type SupportPort,
  type ColliderRecipe,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  freezeData,
  parseLocalId,
  parseSymbol,
  type PackPin,
  type SymbolDefinition,
  type Vec3,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { construct } from "./home/construct";
import { type Level } from "./home/forge";
import { homewareSurfaceProfile, materialId } from "./home/materials";
import kettle, { buildSeatedKettle } from "./kitchen/kettle";

const key = (s: string) => parseSymbol("cookware:" + s, "");
const electricalSupply = key("ElectricalHeat");
const operations = [
  {
    provider: key("hearth"),
    type: key("HearthKettle"),
    served: ["support.0", "support.1", "support.2"],
  },
  {
    provider: key("electric"),
    type: key("ElectricKettle"),
    served: ["electric.base"],
    requiresTechnology: electricalSupply,
  },
] as const;
type Assembly = (typeof operations)[number];
interface Controls {
  readonly radius: number;
  readonly height: number;
  readonly colour: number;
}
type PreparedKettle = PreparedAsset & { readonly controls: Controls };
const base = kettle.presets[0]?.values;
if (!base) throw Error("Missing native kettle dimensions");

/** The two receivers implement one abstract capability. This pack does not
 * make a geographic power decision or participate in standalone Site offers. */
export const countertopKettles: SiteProviderPack = {
  namespace: "cookware",
  version: "1.0.0",
  symbols: [
    { id: key("Kettle"), kind: "type", label: "Table-supported kettle" },
    { id: key("bearing"), kind: "value", label: "Native kettle bearing surface" },
    { id: electricalSupply, kind: "value", label: "Electric supply for locally powered heat" },
    ...operations.flatMap(({ provider, type }, i): readonly SymbolDefinition[] => [
      {
        id: type,
        kind: "type",
        label: i ? "Kettle with electric dock" : "Kettle with flat hearth feet",
        parents: [key("Kettle")],
      },
      {
        id: provider,
        kind: "provider",
        label: i ? "Seat an electric kettle" : "Seat a hearth kettle",
        outputs: [type],
        planReads: [placedFloorSupportQuery.contract],
      },
    ]),
  ],
  recipes: [],
  externalStock: operations.map((operation) => ({
    provider: operation.provider,
    output: operation.type,
    version: "native-kettle/v1",
    ...("requiresTechnology" in operation && { requiresTechnology: operation.requiresTechnology }),
  })),
};

/** Distinct, opt-in authoring contract. The two implementations keep exactly
 * the published native shapes; only the independently checked placement operation
 * and its source field are enrolled in this catalog. */
export const countertopPlacement = freezeData({
  clearance: key("keepUseClear"),
  sourceField: key("placedCounterIntent.v1"),
});

export const placeCountertopKettles: SiteProviderPack = {
  ...countertopKettles,
  version: "1.1.0",
  symbols: [
    ...countertopKettles.symbols,
    {
      id: countertopPlacement.clearance,
      kind: "operation",
      label: "Keep a physical working volume clear beside a countertop appliance",
      signature: { args: [{ kind: "entity" }, { kind: "geometry" }], result: { kind: "boolean" } },
    },
  ],
};

/** The installed selection offers usable electrical heat before the portable
 * hearth form. This ordering is not a grant: local technology and all native
 * dimensions still need their own evidence, and a concrete request stays pinned.
 * @param pin - Exact opt-in cookware definition. @returns Linked, ordered receivers. */
export function countertopKettleReceivers(pin: PackPin) {
  if (!pin.version.startsWith("1.1.0-")) throw RangeError("Exact cookware authoring pin required");
  const linked = new Map(linkCountertopKettles(pin).map((operation) => [operation.id, operation]));
  return [...operations].reverse().map((assembly) => {
    const { provider, type: output } = assembly;
    const operation = linked.get(provider);
    if (!operation) throw Error("Missing declared countertop receiver");
    return Object.freeze({
      provider,
      output,
      sourceField: countertopPlacement.sourceField,
      operation,
      surfaceProfiles: (recipe: PreparedAsset) => kettleSurfaceProfiles(assembly, pin, recipe),
    });
  });
}

function readControls(raw: unknown): Controls {
  const fallback = { radius: 99, height: 134, colour: 0x705049 };
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    Object.keys(raw).some((key) => !Object.hasOwn(fallback, key))
  )
    throw RangeError("Invalid native kettle settings");
  const values = { ...fallback, ...raw } as Controls;
  for (const [value, min, max] of [
    [values.radius, 67, 138],
    [values.height, 93, 199],
    [values.colour, 0, 0xffffff],
  ])
    if (!Number.isInteger(value) || Number(value) < Number(min) || Number(value) > Number(max))
      throw RangeError("Unbounded native kettle setting");
  return values;
}

const kettleValues = (recipe: Assembly, { radius, height, colour }: Controls): GalleryValues => ({
  ...base,
  radius,
  height,
  body: colour,
  footHeight: recipe === operations[0] ? 24 : 0,
  dock: recipe === operations[0] ? 0 : 19,
});
/** @param assembly - Same linked native implementation as the accepted recipe.
 * @param pin - Exact enrolled provider release. @param recipe - Verified retained binding.
 * @returns Only actual named surfaces, keeping recipe tint, optics and finishes distinct. */
function kettleSurfaceProfiles(assembly: Assembly, pin: PackPin, recipe: PreparedAsset) {
  if (recipe.packageDigest !== pin.digest) throw RangeError("Foreign cookware presentation pin");
  const controls = unpack(assembly, recipe).controls;
  const { accent, trim, polish, wear } = kettleValues(assembly, controls);
  if (
    typeof accent !== "number" ||
    typeof trim !== "number" ||
    typeof polish !== "number" ||
    typeof wear !== "number"
  )
    throw RangeError("Unlinked cookware finish controls");
  const settings = { body: controls.colour, accent, trim, polish, wear };
  return [...new Set(recipe.construction.slots.map(({ appearance }) => appearance))].map((id) => {
    if (!id.startsWith("homeware:")) throw RangeError("Foreign native cookware finish");
    return homewareSurfaceProfile(materialId({ material: id.slice("homeware:".length) }), settings);
  });
}

const render = (recipe: Assembly, values: GalleryValues, level: Level) =>
  recipe === operations[0] ? buildSeatedKettle(values, level, 7) : kettle.render(values, level);

/** Measure the actual same-part shell and a positive-area downward cap.
 * An absent, horizontal-only ornament cannot be made into a support port. */
function sole(geometry: readonly GeometryBatch[], id: string) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let contact: Vec3 | undefined;
  for (const { surfaces, indices, positions } of geometry) {
    const part = surfaces.find((s) => s.slot === id);
    if (!part) continue;
    const p = (i: number): Vec3 => {
      const k = 3 * Number(indices[i]);
      return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])];
    };
    for (let i = part.firstIndex; i < part.firstIndex + part.indexCount; i += 3) {
      const a = p(i),
        b = p(i + 1),
        c = p(i + 2);
      for (const axis of [0, 1, 2] as const) {
        min[axis] = Math.min(min[axis], a[axis], b[axis], c[axis]);
        max[axis] = Math.max(max[axis], a[axis], b[axis], c[axis]);
      }
      if (
        !contact &&
        a[1] === 0 &&
        b[1] === 0 &&
        c[1] === 0 &&
        (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < -1e-8
      )
        contact = [(a[0] + b[0] + c[0]) / 3, 0, (a[2] + b[2] + c[2]) / 3];
    }
  }
  return contact && min[1] === 0 && max[1] > 0 ? { min, max, contact } : undefined;
}

function buildDescription(assembly: Assembly, settings: GalleryValues) {
  const native = construct(
    { ...kettle, render: (values, lod) => render(assembly, values, lod) },
    settings,
  );
  const reference = render(assembly, settings, 0).geometry;
  const supports: SupportPort[] = [];
  const colliders: ColliderRecipe[] = [...native.colliders];
  for (const name of assembly.served) {
    const foot = sole(reference, name);
    if (!foot) throw Error("Missing flat native kettle sole");
    const part = parseLocalId(name, "");
    const { min, max, contact } = foot;
    const mid = (i: 0 | 1 | 2) => (min[i] + max[i]) / 2;
    supports.push({
      id: parseLocalId("seat." + name, ""),
      part,
      pose: { position: contact, rotation: [0, 0, 0, 1] },
      version: 1,
      tolerance: 0.0005,
      contract: key("bearing"),
      mode: "requiresSupport",
      required: true,
      loadNewtons: 7 / assembly.served.length,
    });
    colliders.push({
      id: part,
      part,
      response: "solid",
      pose: { position: [mid(0), mid(1), mid(2)], rotation: [0, 0, 0, 1] },
      shape: { kind: "box", size: [max[0] - min[0], max[1], max[2] - min[2]] },
    });
  }
  return {
    ...native,
    supports,
    colliders,
    lods: native.lods.map((lod) => {
      if (!supports.every((p) => lod.exactParts.includes(p.part)))
        throw Error("Missing stable native kettle sole");
      return { ...lod, ports: supports.map((p) => p.id) };
    }),
  };
}

function unpack(assembly: Assembly, record: PreparedAsset): PreparedKettle {
  if (
    record.provider !== assembly.provider ||
    record.outputType !== assembly.type ||
    record.recipeVersion !== 1 ||
    !("controls" in record)
  )
    throw RangeError("Unlinked native kettle recipe");
  return { ...record, controls: readControls(record.controls) };
}

/** Open only selected manifest-pinned native receivers. The common placement
 * verifier, not this package, owns the floor grant and publication. */
export function linkCountertopKettles(pin: PackPin) {
  if (
    pin.namespace !== countertopKettles.namespace ||
    (!pin.version.startsWith("1.0.0-") && !pin.version.startsWith("1.1.0-"))
  )
    throw RangeError("Unlinked cookware provider edition");
  return operations.map((assembly) =>
    linkAssetProvider({
      pin,
      id: assembly.provider,
      params: readControls,
      prepared: (record) => unpack(assembly, record),
      create: (): Provider<Controls, PreparedKettle, BuiltAsset> => ({
        plan(_input, control) {
          control.signal.throwIfAborted();
          return { kind: "NeedsDependencies", reads: [placedFloorSupportQuery] };
        },
        async prepare(input, control) {
          control.signal.throwIfAborted();
          const read = input.reads[0],
            observed = input.reads.length === 1 && read && decodePlacedFloorRead(read);
          if (
            input.outputType !== assembly.type ||
            !observed ||
            observed.floor.frame !== input.frame ||
            observed.floor.height !== input.scope.min[1]
          )
            return { kind: "Unknown", reason: "IncompleteContext" };
          if (
            input.budget.work < 6 ||
            input.budget.triangles < 5000 ||
            input.budget.bytes < 200_000
          )
            return { kind: "Unknown", reason: "BudgetExceeded" };
          const controls = readControls(input.params);
          const construction = buildDescription(assembly, kettleValues(assembly, controls));
          control.signal.throwIfAborted();
          return {
            kind: "Witness",
            value: await sealAssetRecipe({
              provider: assembly.provider,
              outputType: assembly.type,
              packageDigest: pin.digest,
              catalog: input.catalog,
              dependencyFingerprint: input.dependencyFingerprint,
              recipeVersion: 1,
              controls,
              construction,
            }),
          };
        },
        async build(request, control) {
          control.signal.throwIfAborted();
          const { prepared, level, budget } = request;
          const { digest, ...native } = unpack(assembly, prepared);
          const lod = native.construction.lods[level];
          if ((level !== 0 && level !== 1 && level !== 2) || !lod)
            return { kind: "Unknown", reason: "Unsupported" };
          if (budget.work < 6 || budget.triangles < lod.maxTriangles || budget.bytes < lod.maxBytes)
            return { kind: "Unknown", reason: "BudgetExceeded" };
          const values = kettleValues(assembly, native.controls);
          if (
            native.packageDigest !== pin.digest ||
            (await hashAssetRecipe(native)) !== digest ||
            canonicalJson(buildDescription(assembly, values)) !== canonicalJson(native.construction)
          )
            return { kind: "Unknown", reason: "Unsupported" };
          control.signal.throwIfAborted();
          return {
            kind: "Witness",
            value: {
              schemaVersion: 1,
              recipe: digest,
              level,
              geometry: render(assembly, values, level).geometry,
            },
          };
        },
      }),
    }),
  );
}
