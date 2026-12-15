# Procedural human motion

[Asset packs](../README.md) · [Timed SDK](../../packages/asset-sdk/motion.ts) · [Governing architecture](../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras) · [Situation inventory](catalog/README.md)

Inspect the [118 storyboards](previews/storyboards/README.md), [six everyday takes](previews/motion.mp4) and [nine action takes](previews/action.mp4). The action reel includes brief bright flashes. The [review guide](previews/README.md) lists the starting frame and visible checkpoints for every take.

The unit of authoring is a set of timed constraints in one right-handed frame. The owner of the rig supplies bind positions, parent indices, semantic joint roles and available facial channels. The owner of a motion supplies paths, clocks, priorities and anchors. A prop attached to a wrist reads its solved frame. A wrist following a moving handle reads an independent frame. Treating both as directors of one another would create a feedback loop.

A query at time t must yield the same pose after a jump, reverse seek or a run of arbitrary display frames. A key negative case is an unreachable anchor under a high-priority contact. An error is evidence for the caller, never permission to stretch a bone or to mark an action as successful. The independent regression combines speech and a moving hand support, then changes the actor and the route.

The pack produces pose data with no drawable triangles. Materials, optical ownership, collider recipes and geometry detail stay with the [skinned asset](../characters/human/README.md). Preview solids and attachments represent input frames, not physical World entities, inventory items or fracture recipes. No natural-language interpretation runs here.

The lightweight [embedded clip adapter](clips.ts) bakes eight in-place examples on demand for legacy Babylon AnimationGroup controls. It takes a parent-ordered rig, derives leg and arm lengths from bind centres and samples local quaternions with closed loop endpoints. It has no dependency on the character pack or editor catalog. Run `npx vitest run human gallery-rig` from the repository root to verify that the same clothing, facial morphs and anatomy still deform on each render level.

[Link geometry and resolved controls](kinematics/README.md) operate entirely in bind and actor space. The solver is independent of both the example library and Babylon.

[Signal compilation](synthesis/README.md) validates a versioned score and separates authoring time from absolute playback time.

[Visual review](previews/README.md) includes every preset and regeneration commands. Edit requirements in the [Asset Browser](../../apps/client/gallery/motion/README.md).

## Run a take

Use Node 22.16–22.x, `npm ci` and `npm run dev`. Open [the animation workspace](http://127.0.0.1:5173/models.html?model=characters%2Fhuman&motion=1). Choose a character or change its geometry in Parameters. Select a performance and use Play, a timeline marker, the frame buttons or a direct seek. Add another layer or score, edit its parameters, inspect the residuals and export the request. The [editor guide](../../apps/client/gallery/motion/README.md) covers target dragging, clipping, isolation and scrubbing. The [movie](previews/motion.mp4) shows six takes at their authored speed.

Application hosts discover the lazy provider via [installation](manifest.ts). The following independent example uses the public SDK and an existing human-like asset rig. It deliberately combines a slow walk, asymmetric fingers and a response after a marker. A new take needs only these data. No preset lookup occurs during compilation.

```ts
import type { AssetRig, MotionProvider, MotionRequest } from "@scenurgy/asset-sdk";

export function perform(provider: MotionProvider, rig: AssetRig) {
  const request: MotionRequest = {
    version: 1,
    seed: 883,
    duration: 3,
    events: [{ id: "cue", time: 1.1 }],
    tracks: [
      { id: "travel", kind: "gait", speed: { range: [0.6, 0.8] }, cadence: 1.8, fadeOut: 0.4 },
      { id: "air", kind: "breath", rate: 14 },
      { id: "carry", kind: "grip", side: "left", curl: 0.64, fingers: { Thumb: 0.33 } },
      {
        id: "reply",
        kind: "speech",
        sync: "cue",
        side: "right",
        cues: [
          { time: 0.2, viseme: "MBP" },
          { time: 0.34, viseme: "AA" },
        ],
      },
    ],
  };
  const take = provider.compile(rig, provider.decode(request));
  return take.sample(1.44);
}
```

The [parameter reference](synthesis/README.md) specifies units, ranges, defaults and compatibility. The [installation test](../../tests/unit/motion-registration.test.ts) exercises discovery without binding the host to one pack. The [composition regression](../../tests/integration/motion-catalog.test.ts) also constructs a fresh provider with no examples and uses a renamed palette.

## Responsibilities and limits

A future Director or semantic adapter can lower an intention into these tracks. An ECS presentation component can own a compiled program, driven by the Action clock. A physics or interaction adapter supplies observed world transforms for semantic part IDs, converted to the score's origin and axes. Pass measured transforms at each tick including seeks. The output supplies target errors, attachment transforms and markers. Only an authoritative action can decide success or move inventory. Restoring a [checkpoint](../../packages/asset-runtime/motion.ts) neither issues a command nor advances simulation. Save the provider edition, exact rig recipe, request including seed, origin, clock and observed inputs in the host's existing timeline.

Role mapping transfers a compatible parent chain with common bind axes. A differently oriented rest basis or a different limb topology needs a rig adapter. There is no automatic physical balancing of two actors, arbitrary mesh grasp planner, muscle model, motion matching library, collision-free route planner, cloth solver or ragdoll simulation. Obstacles are explicit proxies. Mat contact, load and fall recovery are authored kinematics. The model can show skinned surface intersections despite good pivot errors. For a difficult grip inspect the deformed vertices, as the fruit regression does for all five fingers. Terrain changes require current support data or a revised gait profile. Closed contacts take priority over secondary movement, subject to reachability and stronger hard pins. These limits are tracked in [P02](../../docs/PROJECT_ISSUES.md#p02) and [P06](../../docs/PROJECT_ISSUES.md#p06).

## Playback cost and reproducibility

Run `npm run motion:benchmark -- --sweep` from the root. The [benchmark](../../tools/provider-fixtures/motion-benchmark.mjs) builds a real 61-joint character, warms every program with 24 seeks and times synchronous JavaScript in Node. The table is one observed Linux container run on 2026-12-12, Node 22.16.0, Intel Xeon Platinum 8573C. The VM is shared. A score may contain several independently posed performers. The sample includes garbage collection during each timed loop. Vite initialization, rig construction, scene update, skinning, rendering and network time are excluded.

| Operation                              | Samples | Median ms | p95 ms | p99 ms |
| -------------------------------------- | ------: | --------: | -----: | -----: |
| Decode and compile                     |     590 |     0.550 |  4.705 |  9.981 |
| One exact pose across all 118 scores   |  14,160 |     0.323 |  1.441 |  2.912 |
| 32 residents, normal rate              |     240 |     8.348 | 10.712 | 47.457 |
| 32 residents, maximum display pressure |     240 |     7.792 | 12.323 | 22.912 |

The batch mixes sixteen catalog performances with sixteen independently seeded breathing, posture and speech scores. The host advances at 60 Hz with staggered start times across three display levels. Normal scheduling evaluated 5,255 of 7,680 possible actor samples. Maximum pressure evaluated 4,722. Pinned interactions, partners and live anchors stay exact. The higher pressure setting reduced evaluations and median time but the measured p95 rose. The 47.46 ms normal p99 also exceeds a 60 Hz frame budget even before drawing. A scene of 32 simultaneous hard contacts cannot count on these savings. No physical phone was profiled.

The independent sweep samples both ends of each score at intervals of at most 1/60 s. For 23,625 frames it found 2,255 adjacent gait stance pairs. Maximum ankle displacement between such samples was below 1e−12 m. Peak per-step joint rotation was 22.49 degrees or less and peak landmark displacement was under 0.182 m. These are primary-actor samples. The ankle check covers reported gait contacts only. Separate [exchange](../../tests/integration/motion-exchanges.test.ts) and [ensemble](../../tests/integration/motion-ensemble.test.ts) checks reconstruct partners in a common frame. The [independent reconstruction tests](../../tests/integration/motion-catalog.test.ts) also check missing contacts, authored expectations, a renamed rig and the fruit grip on actual near-detail skin.

[Worker preparation](../../apps/client/gallery/gallery.worker.ts) caches up to 181 samples at 30 Hz, further limited by a palette and track budget. The [preview adapter](../../apps/client/gallery/preview-motion.ts) compiles one interactive program on the host as well, to support immediate arbitrary seeks, live observations and cache misses. Superseding an edit releases its job. The solver reuses the bind hierarchy, compiled integrals and joint workspaces but returns independently retainable frame arrays. Each score has bounded work. Very dense simultaneous constraints still need profiling. Production hosts should reserve exact samples for interaction and use [adaptive sampling](../../packages/asset-runtime/motion.ts) for background actors. Babylon applies [GPU skinning and sparse face updates](../../apps/client/gallery/rendering/rig.ts) to the selected geometry tier. OpenTelemetry records the bake span, provider version, seed, frame and diagnostic counts with debug and trace messages.

[Animal motions](animals/README.md) share the score contract and target non-human skeletons.

### Steering an in-place stride

Use `turnStride(heading, goal, dt)` before the ordinary collision sweep, then
`compileFootwork(joints)` on its **accepted** pose. [City Sandbox](../../apps/client/games/city/street-gait.ts)
is the adapter. The pack receives absolute metres (+Z forward) and radians,
not rebased mesh positions. It never claims a navigable position. A 180° reversal
starts with a short pivot; ordinary steering retains full speed. One phase
clock consumes swept travel or pivot arc, whichever requires more steps.
Left/right midstance occur at 0/0.5. Contact anchors and weight transfer
belong to one actor; solved walk/run cycles remain shared and seekable.
Playback of this stateful pass requires replay of fixed steps from reset;
drawing or dropping a frame cannot change the result.

The stance pass reads the blended ankle, holds its world XZ while feasible,
then fades out the last correction in swing. Floor height and foot pitch
come from the source cycle; this is not independent per-shoe terrain
sampling. Large deviations release rather than stretching the limb. Rebuild
legs using measured bind spans, lean into changing speed, and lead turns
with the torso. Reset on transfer, airborne motion and large surface steps.
The separately planned route to the driver door keeps its own heading and
sweep. No new meshes, materials, LOD variants or captured clips are involved.

Run `npx vitest run tests/integration/assets/stride-transfer.test.ts tests/unit/city-walk.test.ts`.
The browser smoke path is `tests/browser/city-sandbox.spec.ts`.
`npx vite-node tools/motion-calibration/transfer.ts` runs the previous and new
steering policies with identical inputs, recording heading time, movement
across the body axis, pelvic travel, shoulder–pelvis angle and centre-plant
slip at 120 Hz. Compare mean and peak displacement and sample counts; these
are per-tick ankle metrics, not total sole drift or a motion-capture match.
