import {
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
} from "@scenurgy/contracts";
import type {
  GenerationAuthority,
  GenerationDraft,
  OperandSchema,
  SymbolDefinition,
} from "@scenurgy/contracts";
import type { WorldGenesis } from "@scenurgy/world";
import {
  circulationRules,
  circulationSetting,
  circulationUses,
  q,
} from "../../semantics/rules/circulation.rules";
import { referenceBounds, siteGroundProfile } from "../../reference-surveys/terraced-reach";
import { captureLinks, checkSupplier, type CirculationSupplier } from "./suppliers";
import { constructionParts } from "./stock";
import { joinPorts, walker } from "./joins";
import { hallRouteProfile } from "./storey-route";
import type { PartProvider } from "./parts";

const entity: OperandSchema = { kind: "entity" },
  length: OperandSchema = { kind: "number", dimension: "length" },
  geometry: OperandSchema = { kind: "geometry" };
const op = (
  name: string,
  label: string,
  args: readonly OperandSchema[],
  direct = false,
): SymbolDefinition => ({
  kind: "operation",
  id: name,
  label,
  signature: {
    args,
    result: { kind: "boolean" },
    ...(direct && { relation: { traversal: "direct" as const } }),
  },
});
export const circulationContext = freezeData({
  setting: circulationSetting,
  continuity: parseDurableId(q("local"), ""),
});
export const circulationScope = freezeData({ ...referenceBounds, max: [64, 32, 64] as const });
/** The exact implementation edition is hashed together with physical and semantic declarations.
 * A restored mesh must use this catalog, its registered provider and the accepted pose. */
export async function installCirculation(
  parts: readonly PartProvider[] = constructionParts,
  suppliers: readonly CirculationSupplier[] = [],
) {
  const links = captureLinks(parts);
  // Snapshot caller-owned bytes and declarations before awaiting the first digest; an extension
  // cannot change a previously checked version or swap suppliers while installation is suspended.
  if (
    suppliers.length > 63 ||
    suppliers.some((p) => p.bytes.byteLength > 1048576) ||
    suppliers.reduce((n, p) => n + p.bytes.byteLength, 0) > 8388608 ||
    links.length + suppliers.reduce((n, p) => n + p.links.length, 0) > 64
  )
    throw RangeError("Circulation installation budget");
  const additions = suppliers.map((p) => ({
    pin: Object.freeze({ ...p.pin }),
    bytes: p.bytes.slice(),
    links: captureLinks(p.links),
  }));
  const symbols: SymbolDefinition[] = [
    { id: circulationSetting, kind: "setting", label: "Construction on a surveyed terrain cell" },
    ...[...new Set(circulationUses.map((u) => u.type))].map((t) => ({
      id: q(t),
      label: t,
      kind: "type" as const,
    })),
    ...circulationUses.flatMap(({ goal, use, label }) => [
      op(q(goal), "Provide " + label, []),
      op(q(use), "Use as " + label, [entity]),
    ]),
    ...Object.keys(joinPorts).map((id) =>
      op(id, id.slice(id.indexOf(":") + 1), [entity, entity], true),
    ),
    op(q("within"), "Contain every rendered and contact vertex within this volume", [
      entity,
      geometry,
    ]),
    op(q("at"), "Pin the placement datum including finished elevation", [entity, geometry]),
    op(q("length"), "Exact configured run length or parcel depth", [entity, length]),
    op(q("width"), "Exact configured clear run width or parcel width", [entity, length]),
    op(q("setback"), "Minimum separation of the entire footprint from surveyed water", [
      entity,
      length,
    ]),
    ...circulationRules.map((r) => r.symbol),
  ];
  const types = new Set<string>();
  for (const p of links) {
    if (
      !p.id.startsWith("circulation:") ||
      !p.type.startsWith("circulation:") ||
      !p.version ||
      !Number.isSafeInteger(p.cost) ||
      p.cost < 0
    )
      throw RangeError("Invalid circulation link");
    if (!types.has(p.type)) {
      types.add(p.type);
      symbols.push({ id: p.type, kind: "type", label: p.label, parents: [...p.interfaces] });
    } else if (
      canonicalJson(symbols.find((s) => s.id === p.type)?.parents) !== canonicalJson(p.interfaces)
    )
      throw RangeError("Conflicting output interfaces");
    symbols.push(
      { id: p.id, kind: "provider", label: p.label, outputs: [p.type] },
      {
        id: p.id + ".design",
        kind: "design",
        label: p.label,
        design: { type: p.type, edition: "v1" },
      },
    );
  }
  const version =
    "1.0.0-" +
    (await canonicalHash({
      construction: 1,
      terrain: siteGroundProfile,
      walker,
      route: hallRouteProfile,
      ports: joinPorts,
      rules: circulationRules.map((r) => r.constructive),
      providers: links.map((p) => [
        p.id,
        p.version,
        p.type,
        p.interfaces,
        p.size,
        p.parameters ?? [],
        p.crossesWater ?? false,
        p.cost,
        p.ports(p.size),
        // Preserve the exact serialized profiles of pre-excavation suppliers.
        ...(p.terrainRiseMm === undefined ? [] : [{ terrainRiseMm: p.terrainRiseMm }]),
        ...(p.upperExitOffsetMm === undefined ? [] : [{ upperExitOffsetMm: p.upperExitOffsetMm }]),
      ]),
    }));
  const manifest = {
    namespace: "circulation",
    version,
    schemaVersion: 1,
    dependencies: [],
    symbols,
  };
  const pin = { namespace: manifest.namespace, version, digest: await canonicalHash(manifest) };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const artifacts = [{ pin, bytes }, ...additions];
  const metadata = await loadCatalog(
    artifacts.map((a) => a.pin),
    { read: (p) => Promise.resolve(artifacts.find((a) => a.pin.digest === p.digest)?.bytes) },
  );
  for (const supplier of additions) await checkSupplier(supplier, metadata, circulationSetting);
  const joined = Object.freeze([...links, ...additions.flatMap((p) => p.links)]);
  return { metadata, pin, links: joined };
}
let installed: ReturnType<typeof installCirculation> | undefined;
export const installedCirculation = () => (installed ??= installCirculation());
export type CirculationInstallation = Awaited<ReturnType<typeof installCirculation>>;

/** @param head - Independently allocated root, never inferred from request bytes.
 * @param kit - Trusted registry recipient. @returns The same bounded authorization
 * for read-only review and for the coordinator's final admission. */
export function circulationAuthority(
  head: WorldGenesis,
  kit: CirculationInstallation,
): GenerationAuthority {
  if (head.catalog !== kit.metadata.lock) throw Error("Unavailable circulation edition");
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: kit.metadata.lock,
    context: circulationContext,
    scope: circulationScope,
    allowPartial: false,
  };
}

/** Common empty authoring envelope. The caller may add goals, explicit roles, spatial pins
 * and any supported combination of directed joins using ordinary World.Generate operands. */
export function circulationDraft(head: WorldGenesis): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId: "circulation:generate",
    context: circulationContext,
    scope: { ...circulationScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [],
    constraints: [],
  };
}
