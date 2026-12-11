# Houses

[First-party packs](../README.md) · [Pack requirements](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md)

This standalone workspace owns one [residential construction family](residential/README.md). A house is built in local metres. Parcel negotiation, furniture, inhabitants, terrain grading, simulation and rendering remain outside the pack. No source photograph or remote model is required at runtime.

The public [parameter codec](residential/parameters.ts) resolves sparse requests to a deterministic assignment. The [stock definitions](residential/draft.ts) carry feature identity and material roles through geometric operations. Run `npx vitest run tests/unit/house-parameters.test.ts` from the repository root for admission and addressing cases.
