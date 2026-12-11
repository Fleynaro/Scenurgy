# Rule declarations

[Rule SDK](../README.md) · [Semantic contract](../../../docs/SEMANTIC_LAYER_PLAN.md) · [Compiler](../compiler/README.md)

[References](references.ts) identify a scope goal, an entity interface, an exact assignment or a lexical member. A string operand is literal text. Pass the reference itself to a predicate to preserve identity. `memberOf(owner, via, item)` selects observed members and also describes a group. `relation(memberOf(...))` selects a positively required edge during goal expansion. The explicit distinction prevents a provisional assignment from masquerading as an observed fact.

[Effects](effects.ts) preserve mandatory constraints, replaceable defaults and weighted preferences. Combining `when`, `and`, `or` and `not` preserves the solver's three-valued logic. A positive entity trigger accepts one unary demand. Membership guards can combine observations. `forEach` wraps each nested effect in a universal quantifier and keeps its priority. A group preference ranks the universal statement once. An incomplete collection can disprove a universal predicate through a known counterexample. It cannot prove the universal true.

```ts
const crew = memberOf(craft, "port:crew", entity("person", "port:Crew"));
const conditions = [
  require("staffing", "port:equals", count(crew), 2),
  forEach(crew, [require("qualified", "port:licensed", crew)]),
  require("crowding", "port:equals", density(crew, 8, "port:density"), 0.25),
  require("boats", "port:equals", capacity(crew, "lifeboats", "port:capacity"), 4),
  require("training", "port:equals", distribution(crew, "training", "medical", "port:share"), 0.5),
];
```

The enclosing declaration binds `craft`. Install the exported `logicSymbols` in its own pinned namespace when using standard connectives, universal quantification or count. Count requires the [solver evaluator](../../solver/evaluation/evaluate.ts) registered under its operation ID. Density takes a positive reference area in square metres. The registered measurement determines the density unit, capacity sharing policy and whether a distribution bin reports count or share. `aggregate` accepts other registered numeric measurements. Missing implementations yield unknown evidence. Group measurements alone do not populate a region.

The [tests](../../../tests/unit/rule-sdk.test.ts) supply explicit measurement adapters and exercise positive, incomplete and refuted cases. Callers import from [the workspace entry point](../index.ts).
