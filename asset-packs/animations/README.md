# Procedural human motion

[Asset packs](../README.md) · [Timed SDK](../../packages/asset-sdk/motion.ts) · [Governing architecture](../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras) · [Situation inventory](catalog/README.md)

The unit of authoring is a set of timed constraints in one right-handed frame. The owner of the rig supplies bind positions, parent indices, semantic joint roles and available facial channels. The owner of a motion supplies paths, clocks, priorities and anchors. A prop attached to a wrist reads its solved frame. A wrist following a moving handle reads an independent frame. Treating both as directors of one another would create a feedback loop.

A query at time t must yield the same pose after a jump, reverse seek or a run of arbitrary display frames. A key negative case is an unreachable anchor under a high-priority contact. An error is evidence for the caller, never permission to stretch a bone or to mark an action as successful. The independent regression combines speech and a moving hand support, then changes the actor and the route.

The pack produces pose data with no drawable triangles. Materials, optical ownership, collider recipes and geometry detail stay with the [skinned asset](../characters/human/README.md). Preview solids and attachments represent input frames, not physical World entities, inventory items or fracture recipes. No natural-language interpretation runs here.

The lightweight [embedded clip adapter](clips.ts) bakes eight in-place examples on demand for legacy Babylon AnimationGroup controls. It takes a parent-ordered rig, derives leg and arm lengths from bind centres and samples local quaternions with closed loop endpoints. It has no dependency on the character pack or editor catalog. Run `npx vitest run human gallery-rig` from the repository root to verify that the same clothing, facial morphs and anatomy still deform on each render level.

[Link geometry and resolved controls](kinematics/README.md) operate entirely in bind and actor space. The solver is independent of both the example library and Babylon.

[Signal compilation](synthesis/README.md) validates a versioned score and separates authoring time from absolute playback time.

[Visual review](previews/README.md) includes every preset and regeneration commands. Edit requirements in the [Asset Browser](../../apps/client/gallery/motion/README.md).
