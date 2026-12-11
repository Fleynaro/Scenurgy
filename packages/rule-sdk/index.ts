/** Trusted declarative pack authoring. All helpers emit data only. */
export { entity, scope, memberOf, relation, ensureExists } from "./authoring/references";
export type { Entity, Member, Existence, Reference, Demand } from "./authoring/references";
export {
  require,
  prefer,
  defaultTo,
  when,
  and,
  or,
  not,
  group,
  forEach,
  aggregate,
  count,
  capacity,
  density,
  distribution,
  quantity,
  logicSymbols,
} from "./authoring/effects";
export type { Predicate, Requirement, Argument, GroupEffect } from "./authoring/effects";
export { defineRule, projectRule, ruleGuide } from "./compiler/rule";
export type { Rule, RuleMetadata, DemandProgram, ObservationProgram } from "./compiler/rule";
