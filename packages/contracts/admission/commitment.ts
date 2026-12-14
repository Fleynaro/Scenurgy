import { array, bool, choice, reject } from "./decode";
import { parseLocalId } from "../values/identity";
import type { LocalId } from "../values/identity";
import { commitmentPolicies, wireRecord } from "./wire-schema";

/** When the authored group requires its checked evidence. */
export type CommitmentPolicy = (typeof commitmentPolicies)[number];

/** Authoring IDs and evidence policy before normalization. */
export interface CommitmentGroupDraft {
  /** Stable request-local group name. */
  readonly id: string;
  /** Declared evidence-delivery policy. */
  readonly policy: CommitmentPolicy;
  /** Entity role roots in this group. */
  readonly roles: readonly string[];
  /** Top-level hard constraints in this group. */
  readonly constraints: readonly string[];
}

/** Canonical named roots and their evidence policy. */
export interface CommitmentGroup extends CommitmentGroupDraft {
  /** Validated local identity unique within the command. */
  readonly id: LocalId;
  /** Canonically sorted role IDs, disjoint from other explicit role groups. */
  readonly roles: readonly LocalId[];
  /** Canonically sorted hard constraints, disjoint from other constraint groups. */
  readonly constraints: readonly LocalId[];
}

/** Exact host scope that can authorize leaving an optional group pending. */
export interface PartialGroupGrant {
  /** The local group the host inspected. */
  readonly id: string;
  /** Role roots covered by the host grant. Order has no meaning. */
  readonly roles: readonly string[];
  /** Hard roots covered by the host grant. Order has no meaning. */
  readonly constraints: readonly string[];
}

/** Trusted partial authority, separate from the canonical command intent. */
interface PartialAuthority {
  /** Host permits some explicitly authorized partial work for this command. */
  readonly allowPartial: boolean;
  /** Exact group memberships eligible for pending outcomes. */
  readonly partialGroups?: readonly PartialGroupGrant[];
}

/** Canonical requested commitment policies, separate from outcome evidence. */
export interface CommitmentIntent {
  /** Initial World generation scope declared by the request. */
  readonly extent: "declaredRoles";
  /** Evidence class checked before actual publication. */
  readonly evidence: "staticGeometry";
  /** Whether the request authorizes partial delivery for eligible explicit groups. */
  readonly allowPartial: boolean;
  /** Empty or omitted declarations share the legacy all-required canonical spelling. */
  readonly groups?: readonly CommitmentGroup[];
}

/**
 * @param selected - Validated, unique group membership.
 * @param allowed - Host-approved membership with no required ordering.
 * @returns Whether both lists denote exactly the same roots.
 */
function sameRoots(selected: readonly string[], allowed: readonly string[]): boolean {
  if (allowed.length !== selected.length) return false;
  const allowedRoots = new Set(allowed);
  return selected.every((root) => allowedRoots.has(root));
}

/**
 * Test explicit host authorization for optional timing. This does not decide
 * whether the group is independent of retained obligations or feasible.
 *
 * @param group - Normalized group from the admitted command.
 * @param authority - Current host partial scope.
 * @returns Whether this exact optional scope may be considered for pending status.
 */
export function permitsPendingGroup(group: CommitmentGroup, authority: PartialAuthority): boolean {
  return (
    authority.allowPartial &&
    group.policy === "optionalLater" &&
    authority.partialGroups?.some(
      (grant) =>
        grant.id === group.id &&
        sameRoots(group.roles, grant.roles) &&
        sameRoots(group.constraints, grant.constraints),
    ) === true
  );
}

/**
 * Assign referenced roots exactly once across the declaration. The seen set
 * spans all groups in this namespace so no root can receive conflicting timing.
 *
 * @param input - Unknown role or constraint list.
 * @param path - Original wire pointer for diagnostics.
 * @param known - Eligible top-level roots in the matching namespace.
 * @param seen - Earlier declarations in this request.
 * @returns Sorted unique local root IDs.
 */
function readRoots(
  input: unknown,
  path: string,
  known: ReadonlySet<string>,
  seen: Set<string>,
): readonly LocalId[] {
  return array(input, path)
    .map((value, index) => {
      const source = path + "/" + String(index);
      const id = parseLocalId(value, source);
      if (!known.has(id)) reject("Unknown or ineligible commitment root", source);
      if (seen.has(id)) reject("Repeated commitment root", source);
      seen.add(id);
      return id;
    })
    .sort();
}

/**
 * @param input - Wire commitment record.
 * @param roleRoots - Admitted role IDs.
 * @param hardRoots - Admitted top-level hard constraint IDs only.
 * @param authority - Host authorization for explicitly optional groups.
 * @returns Canonical intent. Unlisted roots retain required-now semantics.
 */
export function decodeCommitment(
  input: unknown,
  roleRoots: readonly LocalId[],
  hardRoots: readonly LocalId[],
  authority: PartialAuthority,
): CommitmentIntent {
  const raw = wireRecord(input, "/commit", "commit");
  const extent = choice(raw.extent, ["declaredRoles"], "/commit/extent");
  const evidence = choice(raw.evidence, ["staticGeometry"], "/commit/evidence");
  const allowPartial = bool(raw.allowPartial, "/commit/allowPartial");
  const roles = new Set(roleRoots),
    constraints = new Set(hardRoots);
  const groupIds = new Set<string>(),
    assignedRoles = new Set<string>(),
    assignedConstraints = new Set<string>();
  const groups = (raw.groups === undefined ? [] : array(raw.groups, "/commit/groups"))
    .map((entry, index): CommitmentGroup => {
      const path = "/commit/groups/" + String(index);
      const group = wireRecord(entry, path, "commitmentGroup");
      const id = parseLocalId(group.id, path + "/id");
      if (groupIds.has(id)) reject("Duplicate commitment group", path + "/id");
      groupIds.add(id);
      const policy = choice(group.policy, commitmentPolicies, path + "/policy");
      const roleIds = readRoots(group.roles, path + "/roles", roles, assignedRoles);
      const constraintIds = readRoots(
        group.constraints,
        path + "/constraints",
        constraints,
        assignedConstraints,
      );
      if (roleIds.length === 0 && constraintIds.length === 0)
        reject("Commitment group has no roots", path);
      return { id, policy, roles: roleIds, constraints: constraintIds };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // A broad flag neither names deferrable work nor substitutes for a scoped grant.
  if (allowPartial && !authority.allowPartial)
    reject("Partial commitment outside authority", "/commit/allowPartial");
  if (allowPartial && !groups.some((group) => permitsPendingGroup(group, authority)))
    reject("Partial commitment requires an authorized optional group", "/commit/allowPartial");
  return { extent, evidence, allowPartial, ...(groups.length === 0 ? {} : { groups }) };
}
