# Scenurgy — GUI, Viewer and Studio Plan

[Documentation](README.md) · [Editor guide and captures](../apps/client/generation/README.md) · [Testing](TESTING_PLAN.md)

## 1. Current product path

**Home → New world** opens the vector map. Choose exterior or interior,
start with an editable input or an empty seed, then draw and **Generate**.
The same admitted authored data drives examples, imports and normal map
editing. The Models browser and Studio are independent tools; neither is a
second world-generation path. Use the [client source](../apps/client/README.md)
for verified entry points.

Do not present a nonworking save, gameplay or arbitrary natural-language
feature as implemented. Import and export are vector-document operations,
not simulation saves. Contextual status and controls describe what the
current workspace can actually do.

## 2. Author and inspect

Give geometry controls explicit units or labelled scale, and continuously
visible selection/status. SVG tools draw points, polylines and polygons;
camera movement, viewport precision and color overlays never become input
geometry. Preserve an editable draft when navigating, previewing or rejecting
a bad import. Keyboard drawing/movement, visible focus, usable narrow controls,
tap targets and contrast are product requirements. Disabled, canceling and
failure are distinct states.

Use separate inputs for context inheritance, native control pins, scope,
storey, LOD, and material quality. Explain **Auto** versus explicit zero.
Expose source attribution and meaningful diagnostics when the placement or
budget fails. Do not deny a requested feature by simply deleting its shape
or swapping a named example in its place.

## 3. Generate and show truthful progress

Mount the current real worker result when every required native packet in the
window has been admitted. Loading communicates the actual pending work.
Changing input invalidates a job; arriving stale output cannot replace a
newer draft. Keep the last admitted window visible during neighboring demand
and distinguish it from an obsolete preview. If loading takes too long or
fails, retain the established safe boundary and report the blocking issue.

3D inspection includes useful orbit and flight, native hit/part attribution,
wide/cutaway views when appropriate, quality and reversible controls.
Only assert collision, navigation, event semantics or actor readiness when
a corresponding runtime actually supplies them. Camera trajectory alone is
not physics evidence.

## 4. Models, Studio and optional settings

Models selects a native asset; discover applicable controls and capability
from the asset descriptor rather than a UI dispatch by filename. Use a
shared reusable contextual stage, live light, realistic PBR and separate
quality/LOD. Add new presentation data and capabilities through narrow
contracts. Static screenshots and file downloads are useful witnesses, not
a substitute for the native model when interactive inspection is requested.

Studio is a developer surface with actual diagnostics, reproducible fixture
inputs, stable view presets, and limited scope appropriate to the device.
A probe measures boot/physics/worker boundaries without becoming a hidden
scene-generation workflow. Do not require native device sensors or an
external service just to open Home or edit a map.

## 5. Future player UX

Only expose an action, pause, durable save, director dialog, inventory or
character-awareness control when its contract has been implemented and the
client knows what is ready, missing or not authorized. A preview picture of
a capability is not a runtime implementation. Link future play-readiness,
authority and causal history to the [engine plan](IMPLEMENTATION_PLAN.md)
and [runtime stress design](NARRATIVE_DIRECTOR_STRESS_TESTS.md).

## 6. Verification and performance

Drive the actual public Home and editor paths in Playwright. Check edit/import/
export and cancellation, held-out requests, rendering at street scale and
overview, an independent indoor view, and truthful stream-frontier behavior.
Review actual pixels, real geometry, and browser logs/status. Check keyboard
and narrow layout; do not infer smoothness on a physical device from emulation.
Budget cold first usable frame, neighborhood handoff and draw/update costs; idle
or hidden previews should retire unnecessary work.
