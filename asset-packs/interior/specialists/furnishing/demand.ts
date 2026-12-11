import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type {
  Catalog,
  Constraint,
  RuleOverride,
  DurableId,
  GenerationIR,
  LocalId,
  QualifiedSymbol,
  Term,
} from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { discoverProviderAlternatives } from "@scenurgy/solver";
import type { FloorCatalog } from "./catalog";
import { stockParameters } from "./parameters";

/** One fresh object, its selected operation and explicit material/shape constraints. */
export interface Furnishing {
  readonly role: LocalId;
  readonly owner: DurableId;
  readonly type: QualifiedSymbol;
  readonly provider: QualifiedSymbol;
  /** Immutable pin of the provider's own package when prepared for publication. */
  readonly packageDigest?: string;
  readonly params: Readonly<Record<string, string>>;
  /** A member may have one assigned station. Absence means unassigned, never nearest. */
  readonly station?: LocalId;
  readonly reversed: boolean;
  /** Independently authorized exception for the directed assignment at this catalog lock. */
  readonly authorizedAway?: boolean;
  /** Mandatory root excluding the customary orientation for this exact pair. Absent on cold physical readback. */
  readonly hardAway?: Constraint;
}

/** All submitted alternatives carry their exact operation pin for the F11 asset-binding grant. */
export interface FurnishingOffer extends Furnishing {
  readonly packageDigest: string;
  /** This domain row refers to measured live stock and cannot grant genesis. */
  readonly retained?: true;
}

/** One complete finite domain per role. Every row in that domain shares its fresh identity. */
export interface FurnishingPlan {
  readonly domains: readonly (readonly FurnishingOffer[])[];
}

/** @param value - Admitted expression. @returns Bare entity role only, excluding projected properties. */
function ref(value: Term | undefined) {
  return value?.kind === "role" && !value.path.length ? value.ref : undefined;
}

/** @param ir - Admitted goals and their authorized finite closure.
 * @param metadata - The exact verified provider catalog.
 * @param edition - Installed semantics of this lock, including historical concrete interfaces.
 * @returns Distinct concrete alternatives on each role of the functional graph.
 * A foreign clause, a second functional owner or an inapplicable replacement refuses the whole
 * request. In particular, an unsupported material cannot silently receive the pack default. */
export function resolveFurnishing(
  ir: GenerationIR,
  metadata: Catalog,
  edition: FloorCatalog,
):
  | FurnishingPlan
  | "RejectedAssignment"
  | "IncompleteContext"
  | "BudgetExceeded"
  | "Unsupported"
  | undefined {
  // The admitted request and closure already passed host budget and scope checks.
  // Only the resulting physical edges and parameter choices need projection here.
  // The logical session independently evaluates every trigger, including scoped roots.
  const placementInputs = new Set<string>([p.assigned, p.toward, p.away, p.wood, p.style]);
  const roles = new Map(ir.entities.map((role) => [role.id, role.type]));
  const surfaceRoles = new Set<LocalId>();
  const stations = new Map<LocalId, LocalId>(),
    reversed = new Set<LocalId>();
  const facing = new Map<
    LocalId,
    { readonly station: LocalId; readonly root: Constraint; readonly away: boolean }
  >();
  const direct: Constraint[] = [];
  for (const constraint of ir.constraints) {
    const expr = constraint.expression;
    if (constraint.strength !== "hard") return;
    if (expr.kind !== "call" || !placementInputs.has(expr.op)) continue;
    const target = ref(expr.args[0]),
      value = expr.args[1];
    if (!target || !roles.has(target)) return;
    if (!value || expr.args.length !== 2) return;
    if (expr.op === p.assigned) {
      const member = ref(value);
      if (
        !member ||
        !roles.has(member) ||
        (stations.has(member) && stations.get(member) !== target)
      )
        return;
      surfaceRoles.add(target);
      stations.set(member, target);
    } else if (expr.op === p.toward || expr.op === p.away) {
      const member = ref(value);
      if (!member || !roles.has(member)) return;
      const away = expr.op === p.away,
        prior = facing.get(member);
      // Preserve exact ordered endpoints even if the authored facing constraint
      // sorts before its assignment. Facing alone must never create a station.
      if (prior && (prior.station !== target || prior.away !== away)) return;
      facing.set(member, { station: target, root: constraint, away });
    } else if (expr.op === p.wood || expr.op === p.style) direct.push(constraint);
    // Other registered predicates constrain the joined witness in bindFloor. They
    // are never decoded as constructor parameters or silently removed from the IR.
  }
  // Close the provisional assignment relation first. A group requirement may
  // appear before any of the edges that determine its membership.
  for (const [member, requirement] of facing) {
    if (stations.get(member) !== requirement.station) return;
    if (requirement.away) reversed.add(member);
  }
  for (const directive of ir.overrides) {
    const { role } = directive.selector,
      expr = directive.replacement.expression;
    if (
      directive.rule !== p.useRule ||
      directive.effect !== "orientation" ||
      directive.replacement.strength !== "hard" ||
      expr.kind !== "call" ||
      expr.op !== p.away ||
      !stations.has(role) ||
      ref(expr.args[0]) !== stations.get(role) ||
      ref(expr.args[1]) !== role
    )
      return;
    reversed.add(role);
  }
  let remainingOffers = 256;
  const domains: FurnishingOffer[][] = [];
  for (const role of ir.entities) {
    if (role.design || role.subject) return;
    const offers = discoverProviderAlternatives(metadata, ir.context, role.type, remainingOffers);
    if (typeof offers === "string") return offers;
    // Charge before filtering. Many incompatible outputs must not hide an expensive lookup.
    remainingOffers -= offers.length;
    const station = stations.get(role.id);
    const direction = facing.get(role.id);
    const owner = parseDurableId("layout:" + role.id, "");
    const domain = offers.flatMap((offer) => {
      const isSurface = metadata.isSubtype(offer.type, edition.station);
      const isSeat = metadata.isSubtype(offer.type, edition.member);
      // The required relation can narrow a broad role. A free object may use either
      // supported floor contract, and an explicit subtype cannot widen to a sibling.
      if (
        (!isSurface && !isSeat) ||
        (surfaceRoles.has(role.id) && !isSurface) ||
        (station && !isSeat)
      )
        return [];
      return [
        {
          ...offer,
          role: role.id,
          owner,
          params: {},
          ...(station && { station }),
          reversed: reversed.has(role.id),
          ...(reversed.has(role.id) && { authorizedAway: true }),
          ...(direction?.away && { hardAway: direction.root }),
        },
      ];
    });
    if (!domain.length) return "Unsupported";
    domains.push(domain);
  }
  return stockParameters(ir, stations, direct, metadata, edition, domains);
}

/**
 * In this pack toward and away have strictly opposite dot-product signs on the
 * same directed pair. A mandatory away root therefore precludes the customary
 * toward effect for *every* pose, independently of how many the worker tried.
 * Reuse the normal member-scoped override machinery and its root provenance.
 * The author’s hard root still runs; service, clearance and other members retain
 * their original supports. An existing scoped replacement remains authoritative.
 * @param ir - Original admitted request. Its hash, rules and overrides remain immutable.
 * @param roles - Resolved explicit assignments and any pair-checked hard orientation roots.
 * @returns Evaluation context including only these proved, role-specific exclusions.
 */
export function facingContext(ir: GenerationIR, roles: readonly Furnishing[]): GenerationIR {
  const covered = new Set(
    ir.overrides
      .filter((d) => d.rule === p.useRule && d.effect === "orientation")
      .map((d) => d.selector.role),
  );
  const exclusions: RuleOverride[] = [];
  for (const role of roles) {
    if (role.hardAway === undefined || covered.has(role.role)) continue;
    exclusions.push({
      id: role.hardAway.id,
      rule: p.useRule,
      effect: parseLocalId("orientation", ""),
      selector: { role: role.role },
      replacement: role.hardAway,
    });
  }
  return exclusions.length === 0 ? ir : { ...ir, overrides: [...ir.overrides, ...exclusions] };
}
