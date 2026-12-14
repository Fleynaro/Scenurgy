# Settlement semantics

[Settlement pack](../README.md) · [Semantic contracts](../../../docs/SEMANTIC_LAYER_PLAN.md) · [Public exports](../index.ts)

This folder owns **what must be true**, expressed in catalog vocabulary and rule programs. It does not own the search algorithm, material or mesh construction, a list of scenes, or permission to write to World.

[Rules by responsibility](rules/README.md) are compiled with the [rule SDK](../../../packages/rule-sdk/README.md). [Site registration](site.ts) combines published operations and the guide for service dependencies. [Stock dimensions and capabilities](site-stock.ts) remain available to the physical specialist. Run `npx vitest run tests/unit/pack-rule-pins.test.ts` to compare the retained program and vocabulary digests.

## Access policy

[Access vocabulary](access-vocabulary.ts) exports stable IDs and operations. The [access registration](access.ts) publishes both editions and `accessPrograms(areaRole)` through `@scenurgy/settlement-pack`. Bind the area role admitted for this request. A lexical variable identifies each passage.

| When                                                                                  | Required for that exact member               |
| ------------------------------------------------------------------------------------- | -------------------------------------------- |
| An access area contains a member of type `access:Passage`                             | The passage has physical support.            |
| The same membership holds **and** a trusted observation places the passage over water | The passage also permits crossing the water. |

For example, if an area contains two passages but only the second traverses water, both need support and only the second needs a water-crossing witness. A witness for the first does not transfer to the second. Nothing says _how_ to supply either capability. `access:within(entity, geometry)` is available as an explicit request predicate, not an implicit physical observation or another membership relation.

The host pins the vocabulary **and program artifact**, installs the programs as a catalog rule projection, and supplies scoped typed membership, independent observations and candidate evidence. The standard [rule grounder](../../../packages/solver/rules/README.md) derives obligations, and the logical session checks them. Installing this vocabulary does not activate its invariants in every setting; they are enabled in `access:setting`. Missing observations or open membership remain unresolved. Neither a derived constraint nor a catalog capability claim supplies a physical witness. These rules don't create passages, assert observations, pick a provider, or publish anything. Runtime diagnostics belong to the traced solve/verification boundary; evaluating policy data alone has no side effects.

Run `npm exec vitest run tests/integration/settlement/access-policy.test.ts` from the repository root. The [integration tests](../../../tests/integration/settlement/access-policy.test.ts) check renamed roles, unrelated members, failing/unknown evidence, empty versus incomplete membership and setting isolation through the regular admission and solver path.

### Connection goals

The optional `ingress` manifest depends on the exact access vocabulary. An ordinary hard `ingress:connect()` requests a connection within the admitted scope. The first rule requires an area satisfying `ingress:serve(area)`. The second requires a passage related by `access:member(area, passage)`. An explicit served area or directed membership can bind the matching slot. A similarly typed object in another area cannot cover that edge. These are provisional roles and obligations. The access rules and specialist geometry supply the support and water-clearance evidence needed for publication.

The [installation](../specialists/access/catalog.ts) hashes both constructive rule bodies into the supplemental manifest version. `installedGoalAccess()` includes these rules. `installedAccess()` retains the original physical rules and saved catalog digest. Both editions use the same [dispatcher](../../../apps/client/composition/installed.ts) and access providers.

## Building support and entrance frontage

[Frontage vocabulary](building-frontage.ts) preserves physical predicate IDs. [Building frontage](rules/building-frontage.rules.ts) declares **which exact relationship needs
a witness**. A ground-assigned building must be supported by the assigned parcel. An
approach assigned to an entrance must reach that building's threshold. Neither assignment
says the geometry fits. A nearby road is not automatically assigned; a floating building
is not required to bear on a ground parcel simply because both are in the same World.

- `buildingFrontageOperations` preserves the three existing physical predicates and their
  published labels/order. `buildingFrontageRequirements({ building, parcel, approach }, widthM)`
  emits the original three wire constraints with caller-owned roles. Supply distinct
  optional root IDs for multiple joins in the same request.
- `frontageDeclarations` exposes the unbound vocabulary, host-supplied type dependencies and effect descriptions for discovery. Its exported rules have no active setting until a host opts in.
- Fresh policies may additionally install `frontagePolicySymbols(settings)` alongside the existing
  Plot, GroundApproach and measured operations. Provide the World’s configured setting(s),
  not a per-location catalog lock. GroundedBuilding is a capability-bearing semantic type;
  multiple building subtypes may satisfy it.
- For one bound parcel/building scope, the host passes `frontagePrograms({ parcel, building })`
  to the [logical session](../../../packages/solver/README.md). It reads directed assignment
  membership for each bound owner and checks the corresponding measured predicate. An
  unknown edge, open inventory, or missing physical probe cannot prove success. An explicit
  width requirement remains request-local; these rules do not assume a universal walking profile.
- Existing installations can still use the explicit requirements **without** registering
  the new policy in a saved lock. The rule program does not assign coordinates, pick a
  building from a neighborhood, claim native navigation, create missing roles, or write World state.

Run `npm exec vitest run tests/integration/settlement/building-frontage-policy.test.ts`.
The [policy controls](../../../tests/integration/settlement/building-frontage-policy.test.ts)
cover subtype/setting changes on one lock, misplaced foundations, wrong entrances, unknowns
and the original vocabulary/requirement digests. Physical builders and F11 must supply their
own geometry and publication tests; these logical fixtures are not independent terrain surveys.
