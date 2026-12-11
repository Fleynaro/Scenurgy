# Pinned catalogs

[Parent module and public entry](../README.md)

Defines artifact and manifest identity, validates metadata and makes symbols available under an exact content-addressed catalog. This is vocabulary, not a collection of World entities.

**Start here:** [catalog.ts](catalog.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

`Catalog.providerOutputsForType(type, scope)` lazily yields each eligible provider and its exact, setting-visible registered output in provider then type order. One provider can have unrelated or differently scoped outputs. Each output must independently satisfy the requested type through the catalog's ancestry graph. `providersForType` projects that enumeration to distinct provider symbols for runtime opening. These metadata queries read a pinned manifest without executing an implementation. [Provider selection tests](../../../tests/unit/provider-alternatives.test.ts) exercise both views across a second namespace and inactive settings.
