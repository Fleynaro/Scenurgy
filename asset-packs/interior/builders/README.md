# Interior builders

[Interior pack](../README.md) · [Provider links](../worker-assets.ts) · [Furnishing specialist](../specialists/furnishing/README.md)

[Chair](chair/README.md) and [table](table/README.md) own construction parameters, local geometry, functional contacts, surfaces and part identities. Their immutable recipes bind the exact pack digest and output type. Both the model gallery and worker registry use the same implementations. An accepted semantic type alone says nothing about seat clearance.

The layout worker measures the provider's prepared reference body, solves for poses and remeasures the survivors in the floor frame. A foreign supplier may satisfy the same interfaces without inheriting joinery parameters. The [independent supplier tests](../../../tests/integration/generation/furnishing-evidence.test.ts) include high and buried work surfaces and a real worker rebuild.
