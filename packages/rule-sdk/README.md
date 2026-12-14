# Declarative rule SDK

[Engine packages](../README.md) · [Semantic model](../../docs/SEMANTIC_LAYER_PLAN.md#5-rules-and-coherent-families) · [Goal-driven composition](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

A trusted pack declares a rule once using [the public entry point](index.ts). Its [authoring helpers](authoring/README.md) build plain data. The [compiler](compiler/README.md) derives a catalog registration, an inspector record and the program consumed by the [existing solver](../solver/rules/README.md). There are no provider callbacks, World references, subscriptions or worker resources in a declaration.

## A role and its obligations

```ts
import {
  defineRule,
  entity,
  ensureExists,
  require,
  defaultTo,
  prefer,
  when,
} from "@scenurgy/rule-sdk";

const dock = entity("dock", "port:Dock");
const craft = ensureExists("port:rescue", "port:Craft", {
  owner: dock,
  via: "port:assign",
  reuse: "bind-compatible",
});

export const dispatch = defineRule({
  id: "port:dispatch",
  name: "Rescue dispatch",
  description: "A dock on alert needs a rescue craft assigned to it.",
  source: "semantics/rules/rescue.rules.ts",
  match: dock,
  when: when("port:alert", dock),
  then: [
    craft,
    require("assignment", "port:assign", dock, craft),
    defaultTo("facing", "port:faces", craft, dock),
    prefer("speed", { tier: 2, weight: 3 }, "port:rapid", craft),
  ],
});
```

`craft` declares one slot and supplies its typed reference in every use. A compatible assignment can cover that slot. The host grants creation authority separately. A qualified key and owner determine identity, independent of which rules requested that supplier. The actual assignment remains subject to hard checks, including any explicitly supplied edge. Register `dispatch.symbol` in the pack manifest, pin the serialized `dispatch.constructive` program with the installation, and publish `ruleGuide([dispatch])` for discovery. The guide can explain a rule without activating it.

A rule matching observed membership produces a `relational` draft. A host may admit the formal draft through [GenerationGateway](../contracts/admission/README.md) or prepare a formal projection with `projectRule` from a pack's published vocabulary. The [interior declarations](../../asset-packs/interior/semantics/rules/README.md) and [settlement declarations](../../asset-packs/settlement/semantics/rules/README.md) exercise both paths.

## Bounds and checks

A declaration can bind multiple suppliers, including roles owned by another supplier. For example, `const pilot = ensureExists("port:pilot", "port:Crew", { owner: craft, via: "port:crew" })` adds a pilot when the same `then` includes both `pilot` and `require("crew", "port:crew", craft, pilot)`. Predicate arguments may read either handle. Author order cannot change who owns the pilot. Cyclic and dangling ownership are rejected. The existing finite role ceiling and shared work budget still apply. Unknown survey data cannot authorize creation. Guarded membership uses the bounded observation port. A host must register and evaluate any application-specific aggregate and must independently authorize overrides. The SDK provides an authoring contract. It does not add an evaluator or physical specialist to an existing installation.

Run `npx vitest run tests/unit/rule-sdk.test.ts tests/unit/pack-rule-pins.test.ts tests/unit/constructive-goals.test.ts`. [Mixed-effect tests](../../tests/unit/rule-sdk.test.ts) exercise alternatives, unobserved membership, ranked predicates, replacement, quantities, group measures and the actual logical session. [Compatibility fixtures](../../tests/unit/pack-rule-pins.test.ts) retain the original SHA-256 values for five bundles.
