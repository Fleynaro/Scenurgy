import { freezeData, parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, GenerationIR, LocalId } from "@scenurgy/contracts";
import type { WorldGenesis } from "@scenurgy/world";
import type { SiteInstallation, SiteProviderPack } from "../../specialists/site/installation";
import { layeredRoadSitePack } from "../../specialists/site/roads";
import { installLiteralRoads, literalDemandDraft, readLiteralSelection } from "./catalog";

const namespace = "gradejoin";
export const liftOperation = {
  operation: parseSymbol(namespace + ":extend", ""),
  clause: parseLocalId("lift", ""),
};
export const liftWitness = namespace + ":Approach.v1";
const liftPack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  dependencies: [],
  symbols: [
    {
      id: liftOperation.operation,
      kind: "operation",
      label: "Connect an authorized literal approach to measured elevated stock",
      signature: {
        args: [{ kind: "text" }, { kind: "text" }, { kind: "number" }],
        result: { kind: "boolean" },
      },
    },
  ],
});
const issued = new WeakSet<SiteInstallation>();
export const liftLimit = 12;
export const digest = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);

/** Install the explicit combined edition. Standalone literal and road catalogs never change. */
export async function installLiteralElevation(packages: readonly SiteProviderPack[]) {
  const kit = await installLiteralRoads(
    packages.includes(layeredRoadSitePack)
      ? [...packages, liftPack]
      : [...packages, layeredRoadSitePack, liftPack],
  );
  issued.add(kit);
  return kit;
}

/** Package pin for actual new stock (the grade operator and its bounds use their own lock). */
export const liftStockPin = (kit: SiteInstallation) =>
  issued.has(kit) ? kit.metadata.packPin("roads") : undefined;

export interface LiteralLiftSelection {
  /** Existing literal wedge identity, never a new stock or terrain allocation. */
  readonly wedge: DurableId;
  /** Host's exact reviewed corridor nomination. Not a grant or a geometry payload. */
  readonly review: string;
  readonly gradePermille: number;
}

export function literalLiftDraft(
  head: WorldGenesis,
  commandId: DurableId,
  s: LiteralLiftSelection,
) {
  return literalDemandDraft(
    head,
    commandId,
    {
      source: s.wedge,
      aperture: s.review,
      gradePermille: s.gradePermille,
    },
    liftOperation,
  );
}

export function readLiftSelection(ir: GenerationIR): LiteralLiftSelection | undefined {
  const admitted = readLiteralSelection(ir, liftOperation);
  if (admitted)
    return {
      wedge: admitted.source,
      review: admitted.aperture,
      gradePermille: admitted.gradePermille,
    };
  return undefined;
}

export interface LiteralLiftRole {
  readonly role: LocalId;
  readonly kind: "lane" | "bearing";
}

/** Validate bounded, unique approved allocation roles; cannot carry owner IDs by itself. */
export function liftRoles(value: unknown): readonly LiteralLiftRole[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length > liftLimit) return;
  const rows: LiteralLiftRole[] = [];
  const used = new Set<string>();
  for (const item of value as readonly unknown[]) {
    if (item === null || typeof item !== "object") return;
    const row = item as Record<string, unknown>;
    const { role, kind } = row;
    if (
      Object.keys(row).length !== 2 ||
      typeof role !== "string" ||
      used.has(role) ||
      (kind !== "lane" && kind !== "bearing")
    )
      return;
    used.add(role);
    rows.push({ role: parseLocalId(role, "/gradejoin/role"), kind });
  }
  return rows.sort(({ role: a }, { role: b }) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Mint deterministic member IDs from just the actual granted roles and admitted intent. */
export function literalLiftMembers(intent: string, roles: readonly LiteralLiftRole[]) {
  return roles.map(({ role, kind }) => ({
    role,
    kind,
    owner: parseDurableId(namespace + ":" + intent + ":" + role, ""),
    provider: parseSymbol("roads:build." + kind, ""),
    type: parseSymbol(kind === "lane" ? "roads:Lane" : "roads:Bearing", ""),
  }));
}
