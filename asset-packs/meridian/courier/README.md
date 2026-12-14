# Tidemark postal vessel

[Meridian pack](../README.md) · [Design approvals](design.ts) · [Provider](provider.ts) · [Offline authoring tool](../../../tools/write-courier-glb.ts)

This fixed civilian design is a low twin-runner launch for carrying mail. Two widely spaced pontoons support a shorter bridge deck with a broad wheelhouse and an aft mail chest. Length, beam and height are 7 m, 4.5 m and 2.2 m. Each runner has an independently attributable bottom contact on the local zero-height plane; a box across the entire hull would falsely close the central gap. Pontoons are static contact proxies, not a buoyancy simulation. The wheelhouse is a sealed exterior with no visibility promise through the windows.

The [reference model](tidemark-near.glb) and [coarse model](tidemark-far.glb) preserve five parts and both support ports. They contain 556 and 268 triangles, respectively. The far representation keeps every longitudinal station and simplifies rounded section corners; the maximum corner radius is 0.18 m. Approved finishes are `postal` and `harbor`. They alter only the lacquered surfaces, never the geometry, materials' physical substance or subject identity.

From the root run `node --experimental-strip-types tools/write-courier-glb.ts --meridian --check` to verify the shipped files without rewriting them. Run `npm exec vitest run tests/integration/assets/two-couriers.test.ts` to exercise both installed packs, measure actual hull geometry, verify paint isolation and check classified failures. Neither static construction nor the two-setting registry fixture proves flight, guest authorization, durable named-instance commitment or physical-device behavior.

The Studio object chooser exposes Tidemark separately from Atlas Kestrel. The worker links only the exact approved manifest, loads the bundled near/far GLB on demand and uses the existing bounded import spans and diagnostic logs. Run `npm run test:browser -- --grep "Studio renders the Meridian"` to capture both finishes in all five views and verify measured triangle counts and disposal. This preview is isolated from the World writer.

## Models interaction

In Models → Interactions, **Mail chest** lifts the complete sealed compartment, clears the bridge deck by 13 cm, travels aft and lowers between the runners onto the Y=0 inspection plane. **Stow** reverses the same route. This is a dry inspection pose, not simulated flotation, a working lid or a change to the installed World body.

[Retained geometry checks](../../../tests/integration/assets/courier-interactions.test.ts) use the shipped binaries at both detail levels and in both finishes, including return to the exact starting pose.

## Gallery reference

![Tidemark courier: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=meridian%2Ftidemark`): 556 display triangles. This is reference imagery, not a mobile measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Tidemark courier · Postal service**

![Tidemark courier, Postal service, rendered in the asset inspector](../previews/hd/tidemark.jpg)
