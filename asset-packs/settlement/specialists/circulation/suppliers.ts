import { canonicalHash, canonicalJson, parseSymbol } from "@scenurgy/contracts";
import type { Catalog, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { circulationUses, q } from "../../semantics/rules/circulation.rules";
import { joinPorts } from "./joins";
import { measuredPortOffset, type PartProvider } from "./parts";

/** The artifact may be produced independently. The consuming host verifies its exact bytes
 * and dependencies through loadCatalog before accepting any realm-local executable linkage. */
export interface CirculationSupplier {
  readonly pin: PackPin;
  readonly bytes: Uint8Array;
  readonly links: readonly PartProvider[];
}
export function captureLinks(rows: readonly PartProvider[]) {
  if (!rows.length || rows.length > 64 || new Set(rows.map((p) => p.id)).size !== rows.length)
    throw RangeError("Invalid construction provider count");
  return Object.freeze(
    rows
      .map((p) => {
        const reads = p.reads;
        if (
          !p.version ||
          (reads !== undefined &&
            (reads.length > Object.keys(joinPorts).length ||
              new Set(reads).size !== reads.length ||
              reads.some(
                (key) =>
                  !Object.values(joinPorts).some(([port]) => key === port) ||
                  measuredPortOffset(p.ports(p.size)[key]) === undefined,
              ))) ||
          !Number.isSafeInteger(p.cost) ||
          p.cost < 0 ||
          ![p.size.width, p.size.length].every((v) => Number.isFinite(v) && v > 0 && v <= 64000)
        )
          throw RangeError("Invalid construction provider profile");
        return Object.freeze({
          ...p,
          size: Object.freeze({ ...p.size }),
          interfaces: Object.freeze([...p.interfaces]),
          ...(p.parameters && { parameters: Object.freeze([...p.parameters]) }),
          ...(reads && { reads: Object.freeze([...reads].sort()) }),
        });
      })
      .sort((a, b) => (a.id < b.id ? -1 : 1)),
  );
}
/** The provider version names its implementation; the design artifact also seals every data
 * parameter and nominal port that the planner can see before asking for generated geometry. */
export const providerProfile = (p: PartProvider) => [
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
  ...(p.reads?.length ? [{ reads: p.reads }] : []),
];
const artifact = (p: PartProvider) => canonicalHash(providerProfile(p));
/** @param namespace - Independent publisher's namespace. @param version - Its exact edition.
 * @param policy - Exact base vocabulary expected by this provider. @param providers - Local links.
 * @returns Portable metadata bytes, immutable linkage and a separately addressable package pin. */
export async function prepareCirculationSupplier(
  namespace: string,
  version: string,
  policy: PackPin,
  providers: readonly PartProvider[],
): Promise<CirculationSupplier> {
  parseSymbol(namespace + ":pack", "");
  if (namespace === policy.namespace) throw RangeError("A supplier must own a distinct namespace");
  const links = captureLinks(providers),
    types = new Map<string, readonly string[]>(),
    symbols: SymbolDefinition[] = [];
  for (const p of links) {
    if (!p.id.startsWith(namespace + ":"))
      throw RangeError("Foreign circulation provider declaration");
    if (p.type.startsWith(namespace + ":")) {
      const prior = types.get(p.type);
      if (prior && canonicalJson(prior) !== canonicalJson(p.interfaces))
        throw RangeError("Inconsistent supplier interfaces");
      if (!prior) {
        types.set(p.type, p.interfaces);
        symbols.push({ id: p.type, kind: "type", label: p.label, parents: p.interfaces });
      }
    }
    symbols.push(
      { id: p.id, kind: "provider", label: p.label, outputs: [p.type] },
      {
        id: p.id + ".design",
        kind: "design",
        label: p.label,
        design: { type: p.type, edition: "edition." + version, artifactDigest: await artifact(p) },
      },
    );
  }
  const manifest = { namespace, version, schemaVersion: 1, dependencies: [policy], symbols },
    pin = { namespace, version, digest: await canonicalHash(manifest) };
  return { pin, bytes: new TextEncoder().encode(canonicalJson(manifest)), links };
}
/** A valid manifest alone cannot substitute for a different executable profile. Validate outputs,
 * ownership and the design's immutable artifact after the whole dependency graph has been loaded. */
export async function checkSupplier(kit: CirculationSupplier, metadata: Catalog, setting: string) {
  const { namespace, version } = kit.pin;
  // Packs may contain unrelated semantic declarations. Every advertised provider for this
  // installation's supported interfaces needs its own exact executable output.
  const useTypes = [...new Set(circulationUses.map((u) => q(u.type)))];
  for (const type of useTypes)
    for (const declared of metadata.providersForType(type, { setting })) {
      if (declared.id.startsWith(namespace + ":") && !kit.links.some((p) => p.id === declared.id))
        throw RangeError("Missing circulation supplier linkage");
    }
  for (const p of kit.links) {
    if (!p.id.startsWith(namespace + ":")) throw RangeError("Wrong provider namespace");
    const source = metadata.resolve(p.id, "provider", { setting }, "/circulation/provider"),
      design = metadata.resolve(
        p.id + ".design",
        "design",
        { setting },
        "/circulation/design",
      ).design;
    if (
      !useTypes.some((i) => metadata.isSubtype(p.type, i)) ||
      source.outputs?.length !== 1 ||
      source.outputs[0] !== p.type ||
      design?.type !== p.type ||
      design.edition !== "edition." + version ||
      design.artifactDigest !== (await artifact(p)) ||
      p.interfaces.some(
        (i) =>
          !metadata.isSubtype(
            p.type,
            metadata.resolve(i, "type", { setting }, "/circulation/interface").id,
          ),
      )
    )
      throw RangeError("Circulation implementation differs from its pinned declaration");
  }
}
