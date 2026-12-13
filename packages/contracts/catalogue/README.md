# Pinned catalogs

[Parent module and public entry](../README.md)

Defines artifact and manifest identity, validates metadata and makes symbols available under an exact content-addressed catalog. This is vocabulary, not a collection of World entities.

**Start here:** [catalog.ts](catalog.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

`Catalog.providerOutputsForType(type, scope)` lazily yields each eligible provider and its exact, setting-visible registered output in provider then type order. One provider can have unrelated or differently scoped outputs. Each output must independently satisfy the requested type through the catalog's ancestry graph. `providersForType` projects that enumeration to distinct provider symbols for runtime opening. These metadata queries read a pinned manifest without executing an implementation. [Provider selection tests](../../../tests/unit/provider-alternatives.test.ts) exercise both views across a second namespace and inactive settings.

An exact canonical provider or output can narrow this query before enumeration. Exact output is not the same as a different required type: the pinned output must still implement the original requirement. Inactive outputs remain invisible, and a known design is still checked by its domain's executable linkage.

A provider symbol may declare [`parameterChoices`](provider-parameters.ts), for example `[{ "outputType": "maker:Seat", "parameter": "wood", "values": ["oak", "walnut"] }]`. Choices are finite string inputs for one exact listed output. They do not inherit to sibling products and do not give the pack authority to map a semantic operation or execute a callback. At most 64 choices per provider and 64 unique values of at most 128 text units per choice are admitted. A consumer supplies only fields it understands and continues to validate the prepared and materialized output. Existing manifests without the field keep their canonical lock. The [manifest suite](../../../tests/unit/manifest.test.ts) verifies the pin, shape and bounds.

A pinned operation signature may declare `connective` as `and`, `or` or `not`. Its operands and result must be boolean. Negation takes exactly one operand. Admission copies this trusted meaning into the normalized call, and the solver supplies its three-valued truth function. The digest-checked [manifest decoder](manifest.ts) and [catalog validator](catalog.ts) reject incompatible declarations. Existing predicate signatures keep their installed evaluator semantics.
