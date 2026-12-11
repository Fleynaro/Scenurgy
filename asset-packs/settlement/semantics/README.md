# Settlement semantics

[Settlement pack](../README.md) · [Semantic contracts](../../../docs/SEMANTIC_LAYER_PLAN.md) · [Public exports](../index.ts)

This folder owns **what must be true**, expressed in catalog vocabulary and rule programs. It does not own the search algorithm, material or mesh construction, a list of scenes, or permission to write to World.

## Access policy

[access-policy.ts](access-policy.ts) exports the stable IDs, discoverable symbols and `accessPrograms(areaRole)` from `@scenurgy/settlement-pack`. Bind the area role that was admitted for this request; a stable lexical variable identifies each passage, not the first member and not the area itself.

| When                                                                                  | Required for that exact member               |
| ------------------------------------------------------------------------------------- | -------------------------------------------- |
| An access area contains a member of type `access:Passage`                             | The passage has physical support.            |
| The same membership holds **and** a trusted observation places the passage over water | The passage also permits crossing the water. |

For example, if an area contains two passages but only the second traverses water, both need support and only the second needs a water-crossing witness. A witness for the first does not transfer to the second. Nothing says _how_ to supply either capability. `access:within(entity, geometry)` is available as an explicit request predicate, not an implicit physical observation or another membership relation.

The host pins the vocabulary **and program artifact**, installs the programs as a catalog rule projection, and supplies scoped typed membership, independent observations and candidate evidence. The standard [rule grounder](../../../packages/solver/rules/README.md) derives obligations, and the logical session checks them. Installing this vocabulary does not activate its invariants in every setting; they are enabled in `access:setting`. Missing observations or open membership remain unresolved. Neither a derived constraint nor a catalog capability claim supplies a physical witness. These rules don't create passages, assert observations, pick a provider, or publish anything. Runtime diagnostics belong to the traced solve/verification boundary; evaluating policy data alone has no side effects.

Run `npm exec vitest run tests/integration/settlement/access-policy.test.ts` from the repository root. The [integration tests](../../../tests/integration/settlement/access-policy.test.ts) check renamed roles, unrelated members, failing/unknown evidence, empty versus incomplete membership and setting isolation through the regular admission and solver path.
