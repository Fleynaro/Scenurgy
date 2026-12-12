# Houses

[First-party packs](../README.md) · [Pack requirements](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md)

This standalone workspace owns one [residential construction family](residential/README.md). A house is built in local metres. Parcel negotiation, furniture, inhabitants, terrain grading, simulation and rendering remain outside the pack. No source photograph or remote model is required at runtime.

The public [parameter codec](residential/parameters.ts) resolves sparse requests to a deterministic assignment. The [stock definitions](residential/draft.ts) carry feature identity and material roles through geometric operations. Run `npx vitest run tests/unit/house-parameters.test.ts` from the repository root for admission and addressing cases.

## Installed provider

The [trusted generation entry](manifest.ts) lazily loads the [worker manifest](worker-assets.ts). The edition declares one setting-independent type `houses:House` and operation `houses:residential`. The host calls [linkHouse](index.ts) with the verified pin, then prepares and builds through the SDK. New assignment inputs can be sparse. Saved recipes require a complete version-one assignment, verified digest and original dependency fingerprint. A second compatible provider would contribute its own trusted registration. This pack has no city-placement policy and does not replace the settlement pack's surveyed cottage.

Run `npm run test:builder -- --provider house` for the registered optical and entrance checks. [Integration tests](../../tests/integration/assets/house.test.ts) exercise the production registry, an unrelated setting, the worker, cold recovery and rejection paths.

## Inspect a house

Run `npm run dev` and open `/models.html?model=houses%2Fresidential`. Select a preset, change any values and press **Regenerate**. **Representation → Cutaway storey** lifts the ceiling of the selected floor in Near. Use **Top** for a plan. **Interior → Build empty rooms (Near)** switches off the entire internal structure. **Style mix** sliders may all be nonzero. To compare condition alone, select **Izba** and then **Last winter**. Both use the same seed.

The [gallery entry](gallery.ts) supplies [editable examples](residential/examples.ts) and a [single-level projection](residential/preview.ts). Isolated previews have no persistent contacts and do not run the permanent construction inventory. The worker uses the identical seed derivation, survey, mesh writer and surface owners. [Unit tests](../../tests/unit/house-gallery.test.ts) exercise every preset on all levels and the existing model prompt serializer. The [browser fixture](../../tests/browser/house.spec.ts) checks the workbench and exports actual camera views.
