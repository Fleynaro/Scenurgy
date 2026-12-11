import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR, LocalId, Term } from "@scenurgy/contracts";
import { known, unknown } from "@scenurgy/solver";
import type { EvidenceValue, OperationEvaluator } from "@scenurgy/solver";
import { referenceBounds } from "../../reference-surveys/terraced-reach";
import {
  houseIds,
  houseOps,
  riverSiteOffers as offers,
  riverSiteOps as ops,
  roleDefinition,
} from "./river-site-design";
import type { CompoundRole, SiteRole } from "./river-site-design";

export interface SiteRequirements {
  readonly ids: Readonly<Record<SiteRole, LocalId>>;
  readonly reliefM: number;
  readonly setbackM: number;
  readonly house?: { readonly id: LocalId; readonly doorWidthM: number };
}
const openCommit = (c: { readonly extent: string; readonly evidence: string }) =>
  c.extent === "declaredRoles" && c.evidence === "staticGeometry";
const plainRole = (term: Term | undefined, id: LocalId) =>
  term?.kind === "role" && term.ref === id && term.path.length === 0;
const metres = (term: Term | undefined) =>
  term?.kind === "quantity" && term.value.unit === "m" && term.value.value >= 0
    ? term.value.value
    : undefined;
/** Recognize a bounded executable fragment of the already validated IR. Do not read request JSON
 * here or "do our best" with extra roots, unmeasured preferences, foreign geometry or stronger tiers. */
export function readSiteRequirements(
  ir: GenerationIR,
  withHouse = false,
): SiteRequirements | undefined {
  if (
    ir.entities.length !== (withHouse ? 5 : 4) ||
    !openCommit(ir.commit) ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    canonicalJson(ir.scope) !== canonicalJson(referenceBounds)
  )
    return undefined;
  const ids: Partial<Record<CompoundRole, LocalId>> = {};
  const names: CompoundRole[] = ["land", "river", "plot", "road"];
  if (withHouse) names.push("house");
  for (const name of names) {
    const spec = roleDefinition(name),
      role = ir.entities.find((r) => r.type === spec.type);
    if (
      !role ||
      role.reuse !== "new" ||
      role.worldRef !== undefined ||
      role.subject !== undefined ||
      (role.design !== undefined && role.design !== spec.design)
    )
      return undefined;
    ids[name] = role.id;
  }
  const { land, river, plot, road, house } = ids;
  if (!land || !river || !plot || !road) return undefined;
  let reliefM = 0,
    setbackM = -1,
    hasChannel = false,
    hasApproach = false,
    hasFoundation = false,
    hasDoorRoute = false,
    doorWidthM = -1;
  for (const constraint of ir.constraints) {
    const t = constraint.expression;
    if (constraint.strength !== "hard" || t.kind !== "call") return undefined;
    const [a, b, c] = t.args;
    if (t.op === ops.channel && plainRole(a, river) && plainRole(b, land)) hasChannel = true;
    else if (t.op === ops.approach && plainRole(a, road) && plainRole(b, plot)) hasApproach = true;
    else if (t.op === ops.relief && plainRole(a, land) && metres(b) !== undefined)
      reliefM = Math.max(reliefM, Number(metres(b)));
    else if (
      t.op === ops.setback &&
      plainRole(a, plot) &&
      plainRole(b, river) &&
      metres(c) !== undefined
    )
      setbackM = Math.max(setbackM, Number(metres(c)));
    else if (house && t.op === houseOps.on && plainRole(a, house) && plainRole(b, plot))
      hasFoundation = true;
    else if (house && t.op === houseOps.access && plainRole(a, road) && plainRole(b, house))
      hasDoorRoute = true;
    else if (house && t.op === houseOps.width && plainRole(a, house) && metres(b) !== undefined)
      doorWidthM = Math.max(doorWidthM, Number(metres(b)));
    else return undefined;
  }
  // A different topology is not this joined provider. Mandatory edges can never be silently invented
  // in order to use a hardcoded model, and each optional/repeated minimum is still evaluated by IR search.
  return hasChannel &&
    hasApproach &&
    setbackM >= 0 &&
    (!withHouse || (house && hasFoundation && hasDoorRoute && doorWidthM >= 0))
    ? {
        ids: { land, river, plot, road },
        reliefM,
        setbackM,
        ...(house ? { house: { id: house, doorWidthM } } : {}),
      }
    : undefined;
}

/** Small transferable specialist observations. They can guide search but have no publication authority.
 * A missing placement is not a refutation; scopes and exact offer identities are owned by the journal host. */
export interface SiteMeasures {
  readonly groundPin: string;
  readonly reliefM: number;
  readonly placements: readonly {
    readonly key: "a" | "b";
    readonly setbackM: number;
    readonly witness: string;
    readonly house?: { readonly witness: string; readonly doorWidthM: number };
  }[];
}
const isId = (arg: EvidenceValue | undefined, id: string) =>
  arg?.kind === "known" && arg.value === id;
function minimum(arg: EvidenceValue | undefined): number | undefined {
  return arg?.kind === "known" &&
    typeof arg.value === "object" &&
    "unit" in arg.value &&
    "value" in arg.value &&
    arg.value.unit === "m" &&
    typeof arg.value.value === "number"
    ? arg.value.value
    : undefined;
}
/** Evaluate actual normalized role operands against measured candidates. Selecting the far plot while
 * trying to use the near road is decisively false; absence of any measurement remains undecidable. */
export function siteOperations(facts: SiteMeasures): ReadonlyMap<string, OperationEvaluator> {
  const missing = () => unknown("RiverSiteEvidenceMissing");
  const connected = (
    house: EvidenceValue | undefined,
    counterpart: EvidenceValue | undefined,
    other: "plot" | "road",
  ) => {
    const pair = offers.pairs.find((p) => isId(house, houseIds[p.key]));
    return pair && facts.placements.some((p) => p.key === pair.key && p.house)
      ? known(isId(counterpart, pair[other]))
      : missing();
  };
  return new Map<string, OperationEvaluator>([
    [houseOps.on, ([house, plot]) => connected(house, plot, "plot")],
    [houseOps.access, ([road, house]) => connected(house, road, "road")],
    [
      houseOps.width,
      ([house, threshold]) => {
        const pair = offers.pairs.find((p) => isId(house, houseIds[p.key])),
          measured = facts.placements.find((p) => p.key === pair?.key)?.house,
          m = minimum(threshold);
        return measured && m !== undefined ? known(measured.doorWidthM >= m) : missing();
      },
    ],
    [ops.channel, ([river, land]) => known(isId(river, offers.river) && isId(land, offers.land))],
    [
      ops.relief,
      ([land, threshold]) => {
        const m = minimum(threshold);
        return isId(land, offers.land) && m !== undefined ? known(facts.reliefM >= m) : missing();
      },
    ],
    [
      ops.setback,
      ([plot, river, threshold]) => {
        const pair = offers.pairs.find((p) => isId(plot, p.plot)),
          row = facts.placements.find((p) => p.key === pair?.key),
          m = minimum(threshold);
        return row && isId(river, offers.river) && m !== undefined
          ? known(row.setbackM >= m)
          : missing();
      },
    ],
    [
      ops.approach,
      ([road, plot]) => {
        const pair = offers.pairs.find((p) => isId(road, p.road));
        return pair && facts.placements.some((p) => p.key === pair.key)
          ? known(isId(plot, pair.plot))
          : missing();
      },
    ],
  ]);
}
