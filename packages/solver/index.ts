export {
  discoverProviderAlternatives,
  projectProviderAlternatives,
  providerAssignmentRowLimit,
  openProviderAssignments,
  searchProviderAlternatives,
  strongerTrialFailure,
} from "./solving/provider-alternatives";
export type {
  ProviderAlternative,
  ProviderAssignments,
  ProviderTrial,
} from "./solving/provider-alternatives";
export { booleanDomain, integerDomain, finiteDomain } from "./evaluation/domain";
export type { Scalar, Assignment, FiniteDomain } from "./evaluation/domain";
export { FiniteSearch } from "./solving/search";
export type {
  Check,
  FiniteConstraint,
  SearchLimits,
  SearchPropagation,
  SearchObjective,
  SearchTieKey,
  SearchRanking,
  SearchStats,
  SearchResult,
} from "./solving/search";
export {
  directRelation,
  ExpressionEvaluator,
  known,
  unknown,
  equality,
  distinct,
  conjunction,
  disjunction,
  negation,
  count,
} from "./evaluation/evaluate";
export type {
  Membership,
  SemanticValue,
  EvidenceValue,
  OperationEvaluator,
  EvaluationEnvironment,
} from "./evaluation/evaluate";
export { propagateFinite } from "./solving/propagate";
export type { DomainRelation, PropagationResult } from "./solving/propagate";
export { propagateNumeric } from "./evaluation/interval";
export type { NumericDomain, NumericEquation, NumericResult } from "./evaluation/interval";
export { scorePreferences, compareObjectives } from "./solving/objective";
export type { PreferenceMeasurement, TierScore, ObjectiveScore } from "./solving/objective";
export { expandLocalRules } from "./rules/rules";
export type {
  RuleSupport,
  RelationAntecedent,
  PendingRule,
  RuleExpansionLimits,
  RuleExpansion,
} from "./rules/rules";
export { enumerateRoles } from "./roles/roles";
export type { RoleScope, RoleCandidates, RoleEvaluationHead, RoleReadView } from "./roles/roles";
export { captureRoleSnapshot, readRoleSnapshot } from "./roles/role-snapshot";
export { decodeRoleScopes, decodeRoleSnapshot } from "./roles/role-snapshot-decoder";
export type {
  CapturedRoleEntity,
  CapturedRoleSubject,
  RoleSnapshot,
  RoleSnapshotOptions,
  RoleSnapshotStamp,
} from "./roles/role-snapshot";
export { LogicalSession } from "./solving/session";
export type { LogicalReadPort, LogicalResult, LogicalSessionOptions } from "./solving/session";
export type { AppliedRuleEffect } from "./rules/effective-rules";
export { collectRoles } from "./rules/program-roles";
export type { CatalogRelationTrigger } from "./rules/relation-program";
export type { CatalogDefaultAssumption, DefaultDefeat } from "./rules/predicate-default";
export type { CatalogRuleProjection } from "./rules/catalog-overlay";
export type {
  LogicalInstrumentation,
  LogicalObservation,
  LogicalOutcome,
  LogicalPhase,
} from "./solving/instrumentation";
export { resolveDefaults } from "./rules/defaults";
export type {
  DefaultCandidate,
  MandatoryValue,
  DefaultSelection,
  SuppressedDefault,
  DefaultConflict,
  DefaultResolution,
} from "./rules/defaults";
export { spatialFieldAtLeast, fieldAtLeastOperation } from "./evaluation/spatial-field";
export type { FieldAtLeastOptions } from "./evaluation/spatial-field";
export { expandConstructiveGoals } from "./rules/constructive-goals";
export {
  expandConstructiveAlternatives,
  replayConstructiveChoices,
  retainedConstructiveChoices,
  type ConstructiveChoice,
} from "./rules/constructive-alternatives";
export type {
  AuthoredSlotBinding,
  ConstructiveExpansion,
  ConstructiveFailure,
  ConstructiveOptions,
  ExpandedConstructiveGoals,
  GoalProvenance,
  GoalReference,
  ConstructiveSupport,
} from "./rules/constructive-goals";
export type {
  ConstructiveEndpoint,
  ConstructiveRequirement,
  ConstructiveRule,
  ConstructiveSlot,
} from "./rules/constructive-program";
export { rolePopulations } from "./solving/multiplicity";
export type { Multiplicity, RolePopulation } from "./solving/multiplicity";
